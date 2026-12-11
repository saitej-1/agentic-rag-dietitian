from fastapi.testclient import TestClient
from app.server import app

c = TestClient(app)

def test_entities():
    r = c.post("/entities", json={"text": "Can I drink alcohol with Crocin and eat spinach?"}).json()
    assert r == {"drugs": ["acetaminophen"], "foods": ["alcohol", "leafy green vegetables"]}

def test_embed_shape_and_unit_length():
    v = c.post("/embed", json={"texts": ["warfarin and spinach", "grapefruit"]}).json()["vectors"]
    assert len(v) == 2 and len(v[0]) == 384
    assert abs(sum(x * x for x in v[0]) - 1) < 1e-3

def test_embed_rejects_empty():
    assert c.post("/embed", json={"texts": []}).status_code == 422
