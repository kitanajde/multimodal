const express = require('express');
const axios = require('axios');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

// Yapılandırma - İleride Docker veya farklı port kullanımı için kolaylık
const OTP_PORT = process.env.OTP_PORT || 8080;
const OTP_URL = `http://localhost:${OTP_PORT}/otp/routers/default/index/graphql`;

app.post('/get-route', async (req, res) => {
    const { from, to } = req.body;

    if (!from || !to) {
        return res.status(400).json({ error: 'Başlangıç ve varış koordinatları gereklidir.' });
    }

    // Zaman ayarlarını dinamik alıyoruz (OTP için ISO formatı önemlidir)
    const now = new Date();
    const currentDate = now.toISOString().split('T')[0];
    const currentTime = now.toTimeString().split(':').slice(0, 2).join(':');

    const graphqlQuery = {
        query: `
      query IzmirPlan($fromLat: Float!, $fromLon: Float!, $toLat: Float!, $toLon: Float!, $date: String!, $time: String!) {
        plan(
          from: { lat: $fromLat, lon: $fromLon }
          to:   { lat: $toLat, lon: $toLon }
          date: $date
          time: $time
          numItineraries: 5
          transportModes: [
            { mode: WALK }, { mode: BUS }, { mode: RAIL }, { mode: TRAM }, { mode: SUBWAY }
          ]
        ) {
          itineraries {
            legs {
              mode
              duration
              from { name lat lon stop { id } }
              to   { name lat lon stop { id } }
              route { shortName longName }
              legGeometry { points }
            }
          }
        }
      }`,
        variables: {
            fromLat: parseFloat(from.lat),
            fromLon: parseFloat(from.lon),
            toLat: parseFloat(to.lat),
            toLon: parseFloat(to.lon),
            date: currentDate,
            time: currentTime
        }
    };

    try {
        // Zaman aşımı (timeout) eklemek iyi bir pratiktir, OTP bazen yoğun olabilir
        const response = await axios.post(OTP_URL, graphqlQuery, { timeout: 10000 });

        if (response.data?.errors) {
            console.error('OTP GraphQL Hatası:', response.data.errors);
            return res.status(400).json({ error: 'Rota hesaplanırken bir sorun oluştu.' });
        }

        const itineraries = response.data?.data?.plan?.itineraries || [];
        return res.json(itineraries);

    } catch (error) {
        console.error('Backend Hatası:', error.message);
        return res.status(500).json({ error: 'Ulaşım sunucusuna (OTP) şu an ulaşılamıyor.' });
    }
});

app.listen(3000, () => {
    console.log('🚀 API Sunucusu http://localhost:3000 adresinde aktif');
});