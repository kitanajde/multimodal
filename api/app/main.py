import os
import httpx
from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware

OTP_GQL_URL = os.getenv("OTP_GQL_URL", "http://localhost:8080/otp/gtfs/v1")

app = FastAPI(title="Multimodal OTP2 API (GraphQL)")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # demo için; prod'da domain kısıtla
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

PLAN_QUERY = """
query Plan($from: InputCoordinates!, $to: InputCoordinates!, $dateTime: String!, $modes: Modes) {
  plan(from: $from, to: $to, dateTime: $dateTime, modes: $modes) {
    itineraries {
      duration
      walkDistance
      transfers
      legs {
        mode
        startTime
        endTime
        distance
        route { shortName longName }
        from { name lat lon }
        to   { name lat lon }
      }
    }
  }
}
"""

@app.get("/health")
async def health():
    return {"ok": True, "otp_gql_url": OTP_GQL_URL}

@app.get("/route")
async def route(
    from_lat: float = Query(...),
    from_lon: float = Query(...),
    to_lat: float = Query(...),
    to_lon: float = Query(...),
    date_time: str = Query(..., description="ISO-8601 e.g. 2025-12-25T12:00"),
):
    """
    OTP2 GTFS GraphQL API'deki plan query'yi çağırır ve ham sonucu döndürür.
    Bir sonraki adım: response'u UI için normalize edeceğiz + geometri/polyline isteyeceğiz.
    """
    variables = {
        "from": {"lat": from_lat, "lon": from_lon},
        "to": {"lat": to_lat, "lon": to_lon},
        "dateTime": date_time,
        # Basit: yürüyüş + transit
        "modes": {"walk": True, "transit": True},
    }

    payload = {"query": PLAN_QUERY, "variables": variables}

    async with httpx.AsyncClient(timeout=60) as client:
        r = await client.post(OTP_GQL_URL, json=payload)
        r.raise_for_status()
        data = r.json()

    # GraphQL hata dönmüşse görünür kıl
    if "errors" in data:
        return {"errors": data["errors"], "data": data.get("data")}

    return data
