import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_PATH = PROJECT_ROOT / "Backend"
sys.path.insert(0, str(BACKEND_PATH))

from app.database import get_db
from app.models import (
    AuditLogModel,
    Base,
    FelhasznaloModel,
)
from app import main as main_module
from app.main import app, hash_password

@asynccontextmanager
async def disabled_lifespan(app):
    yield


app.router.lifespan_context = disabled_lifespan
@pytest.fixture()
def client():
    test_engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )

    TestingSessionLocal = sessionmaker(
        autocommit=False,
        autoflush=False,
        bind=test_engine,
    )

    Base.metadata.create_all(bind=test_engine)
    test_db = TestingSessionLocal()
    test_db.add(
        FelhasznaloModel(
            nev="Teszt admin",
            email="admin@example.com",
            hashed_password=hash_password("admin-password"),
            szerepkor="Admin",
            is_mesterkulcs=False,
        )
    )
    test_db.add(
        FelhasznaloModel(
            nev="Teszt igazgató",
            email="director@example.com",
            hashed_password=hash_password("director-password"),
            szerepkor="Igazgató",
            is_mesterkulcs=False,
        )
    )
    test_db.add(
        FelhasznaloModel(
            nev="Teszt portás",
            email="porter@example.com",
            hashed_password=hash_password("porter-password"),
            szerepkor="Portás",
            is_mesterkulcs=False,
        )
    )
    test_db.commit()
    admin = test_db.query(FelhasznaloModel).filter_by(
        email="admin@example.com"
    ).first()
    test_db.add(
        AuditLogModel(
            felhasznaloid=admin.id,
            idobelyeg=datetime.now(timezone.utc).replace(tzinfo=None),
            muvelet="API művelet",
        )
    )
    test_db.commit()
    test_db.close()

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db

    with TestClient(app) as test_client:
        login = test_client.post(
            "/api/login",
            json={"username": "admin@example.com", "password": "admin-password"},
        )
        assert login.status_code == 200, login.text
        test_client.headers["Authorization"] = (
            f"Bearer {login.json()['access_token']}"
        )
        yield test_client

    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=test_engine)
    test_engine.dispose()


@pytest.fixture()
def alapadatok(client):
    terem = {
        "id": "T101",
        "teremszam": "101",
        "ferohely": 30,
        "epulet": "A",
        "felszereles": "projektor, labor",
    }

    felhasznalo = {
        "nev": "Tej Szerető János",
        "email": "tejesember@tejes.com",
        "password": "TesztJelszo123!",
        "szerepkor": "Oktató",
        "is_mesterkulcs": False,
    }

    terem_response = client.post("/termek", json=terem)
    felhasznalo_response = client.post(
        "/api/register", json=felhasznalo
    )

    assert terem_response.status_code == 200
    assert felhasznalo_response.status_code == 200

    return {
        "terem": terem_response.json(),
        "felhasznalo": felhasznalo_response.json(),
    }

# Alapvető végpontok

def test_kezdooldal(client):
    response = client.get("/")

    assert response.status_code == 200
    assert response.json() == {
        "message": "TeremNyilvantarto API működik"
    }


def test_adatbazis_kapcsolat(client):
    response = client.get("/test-db")

    assert response.status_code == 200
    assert response.json()["result"] == 1


# Termek

def test_termek_listazasa(client):
    response = client.get("/termek")

    assert response.status_code == 200
    assert response.json() == []


def test_terem_letrehozasa(client):
    terem = {
        "id": "T101",
        "teremszam": "101",
        "ferohely": 30,
        "epulet": "A",
        "felszereles": "projektor, labor",
    }

    response = client.post("/termek", json=terem)

    assert response.status_code == 200
    assert response.json()["id"] == "T101"
    assert response.json()["ferohely"] == 30
    assert response.json()["felszereles"] == "projektor, labor"
    keys = client.get("/kulcsok").json()
    assert len(keys) == 1
    assert keys[0]["teremid"] == "T101"
    assert keys[0]["statusz"] == "Elérhető"
    filtered = client.get("/termek?minimum_ferohely=25&felszereles=projektor")
    assert [room["id"] for room in filtered.json()] == ["T101"]


def test_teremhez_manualisan_is_letrehozhato_tovabbi_kulcs(client):
    client.post(
        "/termek",
        json={
            "id": "T101",
            "teremszam": "101",
            "ferohely": 30,
            "epulet": "A",
        },
    )

    response = client.post(
        "/kulcsok",
        json={"teremid": "T101", "nev": "Tartalékkulcs"},
    )

    assert response.status_code == 200
    assert response.json()["teremid"] == "T101"
    assert response.json()["nev"] == "Tartalékkulcs"
    assert len(client.get("/kulcsok").json()) == 2


def test_kulcs_neve_es_teremhez_rendelese_szerkesztheto(client, alapadatok):
    client.post(
        "/termek",
        json={
            "id": "T202",
            "teremszam": "202",
            "ferohely": 20,
            "epulet": "B",
        },
    )
    key = client.post(
        "/kulcsok",
        json={"teremid": "T101", "nev": "Tartalékkulcs"},
    ).json()

    response = client.put(
        f"/kulcsok/{key['id']}",
        json={"teremid": "T202", "nev": "Labor kulcs"},
    )

    assert response.status_code == 200
    assert response.json()["id"] == key["id"]
    assert response.json()["teremid"] == "T202"
    assert response.json()["nev"] == "Labor kulcs"


def test_kulcs_torlese(client, alapadatok):
    key = client.get("/kulcsok").json()[0]

    response = client.delete(f"/kulcsok/{key['id']}")

    assert response.status_code == 200
    assert all(
        item["id"] != key["id"] for item in client.get("/kulcsok").json()
    )


def test_mozgassal_rendelkezo_kulcs_nem_torolheto(client, alapadatok):
    key = client.get("/kulcsok").json()[0]
    movement = client.post(
        "/kulcsmozgasok",
        json={
            "kulcsid": key["id"],
            "felhasznaloid": alapadatok["felhasznalo"]["id"],
            "kiadasideje": "2000-01-01T00:00:00",
        },
    )
    assert movement.status_code == 200

    response = client.delete(f"/kulcsok/{key['id']}")

    assert response.status_code == 409
    assert any(item["id"] == key["id"] for item in client.get("/kulcsok").json())


def test_letezo_terem_szerkesztese(client, alapadatok):
    response = client.put(
        "/termek/T101",
        json={
            "teremszam": "101A",
            "ferohely": 36,
            "epulet": "B",
            "felszereles": "projektor, tábla",
        },
    )

    assert response.status_code == 200
    assert response.json() == {
        "id": "T101",
        "teremszam": "101A",
        "ferohely": 36,
        "epulet": "B",
        "felszereles": "projektor, tábla",
        "emelet": None,
    }


def test_terem_emelet_beallitasa_es_megorzese_szerkesztesnel(client, alapadatok):
    set_floor = client.put(
        "/termek/T101",
        json={
            "id": "T101",
            "teremszam": "101",
            "ferohely": 30,
            "epulet": "A",
            "felszereles": "projektor, labor",
            "emelet": "basement",
        },
    )
    assert set_floor.status_code == 200
    assert set_floor.json()["emelet"] == "basement"

    update_room = client.put(
        "/termek/T101",
        json={
            "id": "T101",
            "teremszam": "101",
            "ferohely": 32,
            "epulet": "A",
            "felszereles": "projektor",
        },
    )

    assert update_room.status_code == 200
    assert update_room.json()["emelet"] == "basement"


def test_terem_azonositojanak_szerkesztese(client, alapadatok):
    key_response = client.post("/kulcsok", json={"teremid": "T101"})
    assert key_response.status_code == 200
    floor_response = client.put(
        "/termek/T101",
        json={
            "id": "T101",
            "teremszam": "101",
            "ferohely": 30,
            "epulet": "A",
            "felszereles": "projektor, labor",
            "emelet": "4",
        },
    )
    assert floor_response.status_code == 200

    response = client.put(
        "/termek/T101",
        json={
            "id": "T101-NEW",
            "teremszam": "101",
            "ferohely": 30,
            "epulet": "A",
            "felszereles": "projektor, labor",
        },
    )

    assert response.status_code == 200
    assert response.json()["id"] == "T101-NEW"
    assert response.json()["emelet"] == "4"
    assert [room["id"] for room in client.get("/termek").json()] == ["T101-NEW"]
    assert client.get("/kulcsok").json()[0]["teremid"] == "T101-NEW"


def test_terem_azonositoja_nem_lehet_meglevo_azonosito(client, alapadatok):
    client.post(
        "/termek",
        json={
            "id": "T202",
            "teremszam": "202",
            "ferohely": 20,
            "epulet": "B",
        },
    )

    response = client.put(
        "/termek/T101",
        json={
            "id": "T202",
            "teremszam": "101",
            "ferohely": 30,
            "epulet": "A",
            "felszereles": "",
        },
    )

    assert response.status_code == 400
    assert response.json()["detail"] == "Ilyen ID-jú terem már létezik."


def test_nem_letezo_terem_szerkesztese_404(client):
    response = client.put(
        "/termek/NINCS",
        json={
            "id": "NINCS",
            "teremszam": "1",
            "ferohely": 1,
            "epulet": "A",
            "felszereles": "",
        },
    )

    assert response.status_code == 404


def test_terem_duplikalt_id(client, alapadatok):
    terem = {
        "id": "T101",
        "teremszam": "101",
        "ferohely": 30,
        "epulet": "A",
    }

    response = client.post("/termek", json=terem)

    assert response.status_code == 400
    assert response.json()["detail"] == (
        "Ilyen ID-jú terem már létezik."
    )


def test_terem_torlese(client, alapadatok):
    response = client.delete("/termek/T101")

    assert response.status_code == 200
    assert response.json()["message"] == "Terem sikeresen törölve."
    assert client.get("/kulcsok").json() == []


def test_terem_kulcsmozgassal_nem_torolheto(client, alapadatok):
    key = client.get("/kulcsok").json()[0]
    movement = client.post(
        "/kulcsmozgasok",
        json={
            "kulcsid": key["id"],
            "felhasznaloid": alapadatok["felhasznalo"]["id"],
            "kiadasideje": "2000-01-01T00:00:00",
        },
    )
    assert movement.status_code == 200

    response = client.delete("/termek/T101")

    assert response.status_code == 409
    assert response.json()["detail"] == "A terem még hivatkozásokkal rendelkezik."


def test_nem_letezo_terem_torlese(client):
    response = client.delete("/termek/NINCS")

    assert response.status_code == 404


def test_felhasznaloi_nevjegy_nem_adja_vissza_az_emailcimeket(client, alapadatok):
    response = client.get("/felhasznalok")

    assert response.status_code == 200
    assert response.json()[0].keys() == {"id", "nev"}


def test_vedett_vegponthoz_bejelentkezes_szukseges(client):
    del client.headers["Authorization"]

    response = client.get("/termek")

    assert response.status_code == 401


def test_swagger_vedett_vegponthoz_bearer_token_szukseges(client):
    schema = client.get("/openapi.json").json()

    assert schema["components"]["securitySchemes"]["HTTPBearer"] == {
        "type": "http",
        "scheme": "bearer",
    }
    assert schema["paths"]["/kulcsok"]["get"]["security"] == [
        {"HTTPBearer": []}
    ]


def test_regisztracio_nem_ad_admin_jogot(client):
    response = client.post(
        "/api/register",
        json={
            "nev": "Nem admin",
            "email": "not-admin@example.com",
            "password": "TesztJelszo123!",
            "szerepkor": "Admin",
            "is_mesterkulcs": True,
        },
    )

    assert response.status_code == 200
    assert response.json()["szerepkor"] == "Oktató"
    assert response.json()["is_mesterkulcs"] is False


def test_admin_letrehozhat_admin_felhasznalot(client):
    response = client.post(
        "/felhasznalok/admin",
        json={
            "nev": "Új admin",
            "email": "new-admin@example.com",
            "password": "TesztJelszo123!",
        },
    )

    assert response.status_code == 200
    assert response.json()["nev"] == "Új admin"
    assert response.json()["email"] == "new-admin@example.com"
    assert response.json()["szerepkor"] == "Admin"
    assert response.json()["is_mesterkulcs"] is False


def test_nem_admin_nem_hozhat_letre_admin_felhasznalot(client):
    registration = client.post(
        "/api/register",
        json={
            "nev": "Oktató",
            "email": "teacher@example.com",
            "password": "TesztJelszo123!",
            "szerepkor": "Oktató",
            "is_mesterkulcs": False,
        },
    )
    assert registration.status_code == 200
    login = client.post(
        "/api/login",
        json={"username": "teacher@example.com", "password": "TesztJelszo123!"},
    )

    response = client.post(
        "/felhasznalok/admin",
        headers={"Authorization": f"Bearer {login.json()['access_token']}"},
        json={
            "nev": "Jogosulatlan admin",
            "email": "unauthorized-admin@example.com",
            "password": "TesztJelszo123!",
        },
    )

    assert response.status_code == 403


def test_oktato_nem_hozhat_letre_termet(client):
    client.post(
        "/api/register",
        json={
            "nev": "Oktató",
            "email": "teacher@example.com",
            "password": "TesztJelszo123!",
            "szerepkor": "Oktató",
        },
    )
    login = client.post(
        "/api/login",
        json={"username": "teacher@example.com", "password": "TesztJelszo123!"},
    )

    response = client.post(
        "/termek",
        headers={"Authorization": f"Bearer {login.json()['access_token']}"},
        json={
            "id": "T202",
            "teremszam": "202",
            "ferohely": 20,
            "epulet": "A",
        },
    )

    assert response.status_code == 403


def test_foglalasi_utkozes_es_egymas_utani_idosav(client, alapadatok):
    start = datetime.now(timezone.utc) + timedelta(days=2)
    end = start + timedelta(hours=1)
    payload = {
        "felhasznaloid": alapadatok["felhasznalo"]["id"],
        "teremid": alapadatok["terem"]["id"],
        "kezdet": start.isoformat(),
        "veg": end.isoformat(),
        "specialis_igeny": "projektor",
    }

    first = client.post("/foglalasok", json=payload)
    collision = client.post(
        "/foglalasok",
        json={**payload, "kezdet": (start + timedelta(minutes=30)).isoformat()},
    )
    adjacent = client.post(
        "/foglalasok",
        json={
            **payload,
            "kezdet": end.isoformat(),
            "veg": (end + timedelta(hours=1)).isoformat(),
        },
    )

    assert first.status_code == 200
    assert first.json()["statusz"] == "aktiv"
    assert first.json()["specialis_igeny"] == "projektor"
    assert collision.status_code == 409
    assert adjacent.status_code == 200


def test_foglalasok_lapozasa(client, alapadatok):
    start = datetime.now(timezone.utc) + timedelta(days=2)
    first = client.post(
        "/foglalasok",
        json={
            "felhasznaloid": alapadatok["felhasznalo"]["id"],
            "teremid": alapadatok["terem"]["id"],
            "kezdet": start.isoformat(),
            "veg": (start + timedelta(hours=1)).isoformat(),
        },
    )
    second = client.post(
        "/foglalasok",
        json={
            "felhasznaloid": alapadatok["felhasznalo"]["id"],
            "teremid": alapadatok["terem"]["id"],
            "kezdet": (start + timedelta(hours=1)).isoformat(),
            "veg": (start + timedelta(hours=2)).isoformat(),
        },
    )

    page_one = client.get("/foglalasok?page=1&limit=1")
    page_two = client.get("/foglalasok?page=2&limit=1")
    page_three = client.get("/foglalasok?page=3&limit=1")

    assert first.status_code == 200
    assert second.status_code == 200
    assert page_one.json()["items"][0]["id"] == first.json()["id"]
    assert page_two.json()["items"][0]["id"] == second.json()["id"]
    assert page_one.json()["page"] == 1
    assert page_one.json()["limit"] == 1
    assert page_one.json()["total"] == 2
    assert page_one.json()["pages"] == 2
    assert page_three.json()["items"] == []
    assert client.get("/foglalasok?page=0").status_code == 422
    assert client.get("/foglalasok?limit=101").status_code == 422


def test_sikeres_foglalas_emailben_visszaigazolast_kuld(
    client, alapadatok, monkeypatch
):
    sent_messages = []

    class FakeSMTP:
        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

        def starttls(self):
            pass

        def login(self, username, password):
            assert username == "smtp-user"
            assert password == "smtp-password"

        def send_message(self, message):
            sent_messages.append(message)

    monkeypatch.setenv("SMTP_HOST", "smtp.example.com")
    monkeypatch.setenv("SMTP_PORT", "587")
    monkeypatch.setenv("SMTP_USERNAME", "smtp-user")
    monkeypatch.setenv("SMTP_PASSWORD", "smtp-password")
    monkeypatch.setenv("SMTP_FROM_EMAIL", "bookings@example.com")
    monkeypatch.setenv("SMTP_STARTTLS", "true")
    monkeypatch.setattr(
        main_module.smtplib,
        "SMTP",
        lambda *_args, **_kwargs: FakeSMTP(),
    )
    start = datetime(2030, 1, 2, 10, tzinfo=timezone.utc)
    end = start + timedelta(hours=1, minutes=30)

    response = client.post(
        "/foglalasok",
        json={
            "felhasznaloid": alapadatok["felhasznalo"]["id"],
            "teremid": alapadatok["terem"]["id"],
            "kezdet": start.isoformat(),
            "veg": end.isoformat(),
        },
    )

    assert response.status_code == 200
    assert len(sent_messages) == 1
    message = sent_messages[0]
    assert message["To"] == "tejesember@tejes.com"
    assert message["From"] == "bookings@example.com"
    assert "sikeresen rögzítettük" in message.get_content()
    assert "Foglalás időpontja: 2030.01.02. 11:00 – 2030.01.02. 12:30" in (
        message.get_content()
    )
    assert "A foglalás eddig érvényes" not in message.get_content()


def test_karbantartas_alatt_nem_lehet_foglalni(client, alapadatok):
    start = datetime.now(timezone.utc) + timedelta(days=3)
    end = start + timedelta(hours=1)
    maintenance = client.post(
        "/karbantartas",
        json={
            "teremid": alapadatok["terem"]["id"],
            "kezdet": start.isoformat(),
            "veg": end.isoformat(),
            "leiras": "Teszt karbantartás",
        },
    )
    booking = client.post(
        "/foglalasok",
        json={
            "felhasznaloid": alapadatok["felhasznalo"]["id"],
            "teremid": alapadatok["terem"]["id"],
            "kezdet": start.isoformat(),
            "veg": end.isoformat(),
        },
    )

    assert maintenance.status_code == 200
    assert booking.status_code == 409


def test_karbantartas_felsorolja_az_erintett_foglalasokat(client, alapadatok):
    start = datetime.now(timezone.utc) + timedelta(days=4)
    end = start + timedelta(hours=1)
    booking = client.post(
        "/foglalasok",
        json={
            "felhasznaloid": alapadatok["felhasznalo"]["id"],
            "teremid": alapadatok["terem"]["id"],
            "kezdet": start.isoformat(),
            "veg": end.isoformat(),
        },
    )

    maintenance = client.post(
        "/karbantartas",
        json={
            "teremid": alapadatok["terem"]["id"],
            "kezdet": start.isoformat(),
            "veg": end.isoformat(),
            "leiras": "Sürgős javítás",
        },
    )

    assert maintenance.status_code == 409
    assert maintenance.json()["detail"]["foglalas_idk"] == [booking.json()["id"]]


def test_portas_nem_hozhat_letre_es_nem_torolhet_karbantartast(
    client, alapadatok
):
    login = client.post(
        "/api/login",
        json={"username": "porter@example.com", "password": "porter-password"},
    )
    assert login.status_code == 200
    porter_headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    start = datetime.now(timezone.utc) + timedelta(days=5)

    maintenance = client.post(
        "/karbantartas",
        headers=porter_headers,
        json={
            "teremid": alapadatok["terem"]["id"],
            "kezdet": start.isoformat(),
            "veg": (start + timedelta(hours=1)).isoformat(),
            "leiras": "Portás által rögzített karbantartás",
        },
    )

    assert maintenance.status_code == 403
    admin_maintenance = client.post(
        "/karbantartas",
        json={
            "teremid": alapadatok["terem"]["id"],
            "kezdet": start.isoformat(),
            "veg": (start + timedelta(hours=1)).isoformat(),
            "leiras": "Admin által rögzített karbantartás",
        },
    )
    assert admin_maintenance.status_code == 200

    porter_delete = client.delete(
        f"/karbantartas/{admin_maintenance.json()['id']}",
        headers=porter_headers,
    )
    assert porter_delete.status_code == 403
    admin_delete = client.delete(
        f"/karbantartas/{admin_maintenance.json()['id']}"
    )
    assert admin_delete.status_code == 200


def test_kulcsmozgas_idobelyeg_szerveroldali_es_visszavetel(client, alapadatok):
    key = client.post(
        "/kulcsok",
        json={"teremid": alapadatok["terem"]["id"], "statusz": "Kiadva"},
    )
    assert key.json()["statusz"] == "Elérhető"
    movement = client.post(
        "/kulcsmozgasok",
        json={
            "kulcsid": key.json()["id"],
            "felhasznaloid": alapadatok["felhasznalo"]["id"],
            "kiadasideje": "2000-01-01T00:00:00",
        },
    )
    assert movement.status_code == 200
    assert movement.json()["visszaadva"] is False
    listed_keys = client.get("/kulcsok")
    assert next(item for item in listed_keys.json() if item["id"] == key.json()["id"])[
        "statusz"
    ] == "Kiadva"
    assert movement.json()["kiadasideje"].startswith(
        datetime.now(timezone.utc).strftime("%Y-%m-%d")
    )
    returned = client.post(
        f"/kulcsmozgasok/{movement.json()['id']}/visszavetel"
    )
    assert returned.status_code == 200
    assert returned.json()["visszavetelideje"] is not None
    assert returned.json()["visszaadva"] is True
    listed_keys = client.get("/kulcsok")
    assert next(item for item in listed_keys.json() if item["id"] == key.json()["id"])[
        "statusz"
    ] == "Elérhető"


def test_terem_tobb_kulcsa_kozul_egyszerre_csak_egy_adhato_ki(client, alapadatok):
    first_key = client.get("/kulcsok").json()[0]
    second_key = client.post(
        "/kulcsok",
        json={"teremid": alapadatok["terem"]["id"]},
    ).json()
    user_id = alapadatok["felhasznalo"]["id"]

    first_issue = client.post(
        "/kulcsmozgasok",
        json={
            "kulcsid": first_key["id"],
            "felhasznaloid": user_id,
            "kiadasideje": "2000-01-01T00:00:00",
        },
    )
    assert first_issue.status_code == 200

    blocked_issue = client.post(
        "/kulcsmozgasok",
        json={
            "kulcsid": second_key["id"],
            "felhasznaloid": user_id,
            "kiadasideje": "2000-01-01T00:00:00",
        },
    )
    assert blocked_issue.status_code == 409
    assert blocked_issue.json()["detail"] == (
        "A terem egy másik kulcsa már ki van adva."
    )

    client.post(
        "/termek",
        json={
            "id": "T202",
            "teremszam": "202",
            "ferohely": 20,
            "epulet": "B",
        },
    )
    other_room_key = next(
        key
        for key in client.get("/kulcsok").json()
        if key["teremid"] == "T202"
    )
    other_room_issue = client.post(
        "/kulcsmozgasok",
        json={
            "kulcsid": other_room_key["id"],
            "felhasznaloid": user_id,
            "kiadasideje": "2000-01-01T00:00:00",
        },
    )
    assert other_room_issue.status_code == 200

    returned = client.post(
        f"/kulcsmozgasok/{first_issue.json()['id']}/visszavetel"
    )
    assert returned.status_code == 200

    allowed_issue = client.post(
        "/kulcsmozgasok",
        json={
            "kulcsid": second_key["id"],
            "felhasznaloid": user_id,
            "kiadasideje": "2000-01-01T00:00:00",
        },
    )
    assert allowed_issue.status_code == 200


def test_kulcs_foglalashoz_kotve_a_foglalashoz_tartozo_teremhez_adodik(
    client, alapadatok
):
    start = datetime.now(timezone.utc) + timedelta(minutes=30)
    end = start + timedelta(hours=1)
    booking = client.post(
        "/foglalasok",
        json={
            "felhasznaloid": alapadatok["felhasznalo"]["id"],
            "teremid": alapadatok["terem"]["id"],
            "kezdet": start.isoformat(),
            "veg": end.isoformat(),
        },
    )
    key = client.post(
        "/kulcsok",
        json={"teremid": alapadatok["terem"]["id"]},
    )
    other_room = client.post(
        "/termek",
        json={
            "id": "T202",
            "teremszam": "202",
            "ferohely": 20,
            "epulet": "B",
            "felszereles": "",
        },
    )
    other_key = client.post("/kulcsok", json={"teremid": "T202"})
    wrong_user_key = client.post(
        "/kulcsok",
        json={"teremid": alapadatok["terem"]["id"]},
    )

    assert booking.status_code == 200
    assert key.status_code == 200
    assert other_room.status_code == 200
    assert other_key.status_code == 200
    assert wrong_user_key.status_code == 200

    movement = client.post(
        "/kulcsmozgasok",
        json={
            "kulcsid": key.json()["id"],
            "felhasznaloid": alapadatok["felhasznalo"]["id"],
            "kiadasideje": start.isoformat(),
            "foglalasid": booking.json()["id"],
        },
    )

    assert movement.status_code == 200
    assert movement.json()["foglalasid"] == booking.json()["id"]
    assert movement.json()["kiadasideje"] == booking.json()["kezdet"]
    assert movement.json()["visszaveteli_hatarido"] == booking.json()["veg"]
    assert next(
        item for item in client.get("/kulcsok").json()
        if item["id"] == key.json()["id"]
    )["statusz"] == "Foglalt"

    wrong_room = client.post(
        "/kulcsmozgasok",
        json={
            "kulcsid": other_key.json()["id"],
            "felhasznaloid": alapadatok["felhasznalo"]["id"],
            "kiadasideje": start.isoformat(),
            "foglalasid": booking.json()["id"],
        },
    )
    assert wrong_room.status_code == 400

    admin_id = next(
        item["id"]
        for item in client.get("/felhasznalok").json()
        if item["nev"] == "Teszt admin"
    )
    wrong_user = client.post(
        "/kulcsmozgasok",
        json={
            "kulcsid": wrong_user_key.json()["id"],
            "felhasznaloid": admin_id,
            "kiadasideje": start.isoformat(),
            "foglalasid": booking.json()["id"],
        },
    )
    assert wrong_user.status_code == 400

    deleted_booking = client.delete(f"/foglalasok/{booking.json()['id']}")
    assert deleted_booking.status_code == 200
    updated_movement = next(
        item
        for item in client.get("/kulcsmozgasok").json()
        if item["id"] == movement.json()["id"]
    )
    assert updated_movement["visszaadva"] is True


def test_kezi_kulcsidoszak_vegen_is_visszavetelig_foglalt_marad(
    client, alapadatok
):
    start = datetime.now(timezone.utc) + timedelta(hours=1)
    deadline = start + timedelta(hours=2)
    key = client.post(
        "/kulcsok",
        json={"teremid": alapadatok["terem"]["id"]},
    )
    payload = {
        "kulcsid": key.json()["id"],
        "felhasznaloid": alapadatok["felhasznalo"]["id"],
        "kiadasideje": start.isoformat(),
        "visszaveteli_hatarido": deadline.isoformat(),
    }

    movement = client.post("/kulcsmozgasok", json=payload)

    assert movement.status_code == 200
    assert movement.json()["visszaveteli_hatarido"] is not None
    assert next(
        item for item in client.get("/kulcsok").json()
        if item["id"] == key.json()["id"]
    )["statusz"] == "Foglalt"
    assert client.post("/kulcsmozgasok", json=payload).status_code == 409

    cancelled = client.post(
        f"/kulcsmozgasok/{movement.json()['id']}/visszavetel"
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["visszaadva"] is True
    assert next(
        item for item in client.get("/kulcsok").json()
        if item["id"] == key.json()["id"]
    )["statusz"] == "Elérhető"


def test_kezi_kulcsidoszak_nem_utkoztetheto_jovobeli_foglalassal(
    client, alapadatok
):
    booking_start = datetime.now(timezone.utc) + timedelta(hours=1)
    booking_end = booking_start + timedelta(hours=1)
    booking = client.post(
        "/foglalasok",
        json={
            "felhasznaloid": alapadatok["felhasznalo"]["id"],
            "teremid": alapadatok["terem"]["id"],
            "kezdet": booking_start.isoformat(),
            "veg": booking_end.isoformat(),
        },
    )
    key = client.post(
        "/kulcsok",
        json={"teremid": alapadatok["terem"]["id"]},
    )

    conflict = client.post(
        "/kulcsmozgasok",
        json={
            "kulcsid": key.json()["id"],
            "felhasznaloid": alapadatok["felhasznalo"]["id"],
            "kiadasideje": (booking_start + timedelta(minutes=10)).isoformat(),
            "visszaveteli_hatarido": (
                booking_end - timedelta(minutes=10)
            ).isoformat(),
        },
    )

    assert booking.status_code == 200
    assert conflict.status_code == 409
    assert "foglalással ütközik" in conflict.json()["detail"]


def test_kezi_kulcsidoszak_nem_blokkolja_a_nem_megjelenes_miatt_felszabadult_termet(
    client, alapadatok
):
    booking_start = datetime.now(timezone.utc) - timedelta(minutes=20)
    booking_end = booking_start + timedelta(hours=1)
    booking = client.post(
        "/foglalasok",
        json={
            "felhasznaloid": alapadatok["felhasznalo"]["id"],
            "teremid": alapadatok["terem"]["id"],
            "kezdet": booking_start.isoformat(),
            "veg": booking_end.isoformat(),
        },
    )
    key = client.post(
        "/kulcsok",
        json={"teremid": alapadatok["terem"]["id"]},
    )
    now = datetime.now(timezone.utc)
    manual_issue = client.post(
        "/kulcsmozgasok",
        json={
            "kulcsid": key.json()["id"],
            "felhasznaloid": alapadatok["felhasznalo"]["id"],
            "kiadasideje": now.isoformat(),
            "visszaveteli_hatarido": (
                now + timedelta(minutes=30)
            ).isoformat(),
        },
    )

    assert booking.status_code == 200
    assert manual_issue.status_code == 200
    listed_bookings = client.get("/foglalasok").json()["items"]
    updated_booking = next(
        item for item in listed_bookings if item["id"] == booking.json()["id"]
    )
    assert updated_booking["statusz"] == "no_show"


def test_kulcs_a_visszahozatali_hatarido_utan_kesesnek_szamit(
    client, alapadatok, monkeypatch
):
    start = datetime.now(timezone.utc)
    deadline = start + timedelta(minutes=1)
    key = client.post(
        "/kulcsok",
        json={"teremid": alapadatok["terem"]["id"]},
    )
    movement = client.post(
        "/kulcsmozgasok",
        json={
            "kulcsid": key.json()["id"],
            "felhasznaloid": alapadatok["felhasznalo"]["id"],
            "kiadasideje": start.isoformat(),
            "visszaveteli_hatarido": deadline.isoformat(),
        },
    )
    assert movement.status_code == 200

    monkeypatch.setattr(
        main_module,
        "_utcnow_naive",
        lambda: deadline.astimezone(timezone.utc).replace(tzinfo=None)
        + timedelta(seconds=1),
    )
    overdue = client.get("/kulcsmozgasok/kesesben")

    assert overdue.status_code == 200
    assert [item["id"] for item in overdue.json()] == [movement.json()["id"]]


def test_lejart_foglalas_no_show_allapotot_kap(client, alapadatok):
    start = datetime.now(timezone.utc) - timedelta(minutes=20)
    booking = client.post(
        "/foglalasok",
        json={
            "felhasznaloid": alapadatok["felhasznalo"]["id"],
            "teremid": alapadatok["terem"]["id"],
            "kezdet": start.isoformat(),
            "veg": (start + timedelta(hours=1)).isoformat(),
        },
    )

    listed = client.get("/foglalasok")
    updated = next(
        item
        for item in listed.json()["items"]
        if item["id"] == booking.json()["id"]
    )
    replacement = client.post(
        "/foglalasok",
        json={
            "felhasznaloid": alapadatok["felhasznalo"]["id"],
            "teremid": alapadatok["terem"]["id"],
            "kezdet": (start + timedelta(minutes=5)).isoformat(),
            "veg": (start + timedelta(minutes=30)).isoformat(),
        },
    )

    assert updated["statusz"] == "no_show"
    assert replacement.status_code == 200


def test_foglalas_kulcsfelvetel_nelkul_is_aktiv_a_turelmi_ido_vegeig(
    client, alapadatok, monkeypatch
):
    monkeypatch.setattr(main_module, "NO_SHOW_GRACE_MINUTES", 15)
    start = datetime.now(timezone.utc) + timedelta(minutes=5)
    booking = client.post(
        "/foglalasok",
        json={
            "felhasznaloid": alapadatok["felhasznalo"]["id"],
            "teremid": alapadatok["terem"]["id"],
            "kezdet": start.isoformat(),
            "veg": (start + timedelta(hours=1)).isoformat(),
        },
    )

    listed = client.get("/foglalasok")
    current = next(
        item
        for item in listed.json()["items"]
        if item["id"] == booking.json()["id"]
    )

    assert current["statusz"] == "aktiv"


def test_kesesben_levo_kulcs_lekerdezese(client, alapadatok, monkeypatch):
    monkeypatch.setattr(main_module, "KEY_OVERDUE_HOURS", 0)
    key = client.post(
        "/kulcsok",
        json={"teremid": alapadatok["terem"]["id"], "statusz": "Elérhető"},
    )
    movement = client.post(
        "/kulcsmozgasok",
        json={
            "kulcsid": key.json()["id"],
            "felhasznaloid": alapadatok["felhasznalo"]["id"],
            "kiadasideje": "2000-01-01T00:00:00",
        },
    )

    overdue = client.get("/kulcsmozgasok/kesesben")

    assert movement.status_code == 200
    assert [item["id"] for item in overdue.json()] == [movement.json()["id"]]


def test_admin_ki_es_visszavonhat_mesterkulcs_jogosultsagot(client, alapadatok):
    user_id = alapadatok["felhasznalo"]["id"]

    granted = client.put(f"/mesterkulcs-jogosultsagok/{user_id}")
    duplicate = client.put(f"/mesterkulcs-jogosultsagok/{user_id}")
    revoked = client.delete(f"/mesterkulcs-jogosultsagok/{user_id}")

    assert granted.status_code == 200
    assert granted.json()["felhasznaloid"] == user_id
    expires_at = datetime.fromisoformat(granted.json()["lejarat"])
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    assert now < expires_at <= now + timedelta(days=1)
    assert duplicate.status_code == 409
    assert revoked.status_code == 200


def test_lejart_mesterkulcs_jogosultsag_ujra_rogzitheto(
    client, alapadatok, monkeypatch
):
    now = datetime(2030, 1, 1)
    monkeypatch.setattr(main_module, "_utcnow_naive", lambda: now)
    user_id = alapadatok["felhasznalo"]["id"]

    granted = client.put(f"/mesterkulcs-jogosultsagok/{user_id}")
    assert granted.status_code == 200
    expires_at = datetime.fromisoformat(granted.json()["lejarat"])
    assert expires_at == now + timedelta(days=1)

    now = expires_at
    active_grants = client.get("/mesterkulcs-jogosultsagok")
    assert active_grants.status_code == 200
    assert active_grants.json() == []

    login = client.post(
        "/api/login",
        json={
            "username": "tejesember@tejes.com",
            "password": "TesztJelszo123!",
        },
    )
    assert login.status_code == 200
    assert login.json()["user"]["is_mesterkulcs"] is False

    renewed = client.put(f"/mesterkulcs-jogosultsagok/{user_id}")
    assert renewed.status_code == 200
    assert datetime.fromisoformat(renewed.json()["lejarat"]) == (
        now + timedelta(days=1)
    )


def test_audit_log_csak_igazgatonak_elerheto(client):
    response = client.get("/audit-log")

    assert response.status_code == 403


def test_audit_log_konkret_esemenyeket_mutat_api_muvelet_nelkul(
    client, alapadatok
):
    start = datetime.now(timezone.utc) + timedelta(days=2)
    booking = client.post(
        "/foglalasok",
        json={
            "felhasznaloid": alapadatok["felhasznalo"]["id"],
            "teremid": alapadatok["terem"]["id"],
            "kezdet": start.isoformat(),
            "veg": (start + timedelta(hours=1)).isoformat(),
        },
    )
    director_login = client.post(
        "/api/login",
        json={
            "username": "director@example.com",
            "password": "director-password",
        },
    )
    assert booking.status_code == 200
    assert director_login.status_code == 200

    audit_log = client.get(
        "/audit-log",
        headers={
            "Authorization": f"Bearer {director_login.json()['access_token']}"
        },
    )

    assert audit_log.status_code == 200
    entries = audit_log.json()
    assert all(entry["muvelet"] != "API művelet" for entry in entries)
    assert any(
        entry["felhasznaloid"] == director_login.json()["user"]["id"]
        and entry["muvelet"] == "Bejelentkezés"
        for entry in entries
    )
    assert any(
        entry["muvelet"] == f"Foglalás létrehozása: {booking.json()['id']}"
        for entry in entries
    )


def test_felhasznalo_torlese_a_kapcsolodo_adatokkal(client, alapadatok):
    user_id = alapadatok["felhasznalo"]["id"]
    start = datetime.now(timezone.utc) + timedelta(days=2)
    booking = client.post(
        "/foglalasok",
        json={
            "felhasznaloid": user_id,
            "teremid": alapadatok["terem"]["id"],
            "kezdet": start.isoformat(),
            "veg": (start + timedelta(hours=1)).isoformat(),
        },
    )
    key = client.post(
        "/kulcsok",
        json={"teremid": alapadatok["terem"]["id"], "statusz": "Elérhető"},
    )
    movement = client.post(
        "/kulcsmozgasok",
        json={
            "kulcsid": key.json()["id"],
            "felhasznaloid": user_id,
            "kiadasideje": "2000-01-01T00:00:00",
        },
    )
    ticket = client.post(
        "/hibajegyek",
        json={
            "felhasznaloid": user_id,
            "teremid": alapadatok["terem"]["id"],
            "leiras": "Teszt hibajegy",
            "statusz": "Nyitott",
        },
    )
    grant = client.put(f"/mesterkulcs-jogosultsagok/{user_id}")

    assert booking.status_code == 200
    assert movement.status_code == 200
    assert ticket.status_code == 200
    assert grant.status_code == 200

    deleted = client.delete(f"/felhasznalok/{user_id}")

    assert deleted.status_code == 200
    assert deleted.json()["message"] == "Felhasználó sikeresen törölve."
    assert all(item["id"] != user_id for item in client.get("/felhasznalok").json())
    assert all(
        item["felhasznaloid"] != user_id
        for item in client.get("/foglalasok").json()["items"]
    )
    assert all(
        item["felhasznaloid"] != user_id
        for item in client.get("/kulcsmozgasok").json()
    )
    assert all(
        item["felhasznaloid"] != user_id
        for item in client.get("/hibajegyek").json()
    )
    assert all(
        item["felhasznaloid"] != user_id
        for item in client.get("/mesterkulcs-jogosultsagok").json()
    )
