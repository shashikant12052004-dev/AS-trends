import tempfile
import unittest
from pathlib import Path
import app as store

USER = dict(email="test@example.com", password="Demo-pass-102", name="Test User")
BAG = [dict(id=1, qty=1, size="M")]
ORDER = dict(
    name="Test Buyer",
    street="Test building",
    city="Test city",
    state="Test state",
    phone="9000000000",
    pincode="110001",
    bag=BAG,
)
HEADERS = {"X-Store": "as"}


class TestStore(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        store.app.config.update(
            TESTING=True, DATABASE=str(Path(folder.name) / "test.db")
        )
        store.init_db()
        self.client = store.app.test_client()
        self.assertEqual(self.post("signup", USER).status_code, 200)

    def post(self, path, body):
        return self.client.post("/api/" + path, json=body, headers=HEADERS)

    def state(self):
        return self.client.get("/api/state").json

    def test_accounts(self):
        self.assertEqual(self.post("signup", USER).status_code, 409)
        self.post("shopping", dict(bag=BAG, saved=[1]))
        self.post("logout", {})
        self.assertIsNone(self.state()["user"])
        self.assertEqual(self.post("shopping", dict(bag=[], saved=[])).status_code, 401)
        self.assertEqual(
            self.post("login", dict(USER, password="badpassword")).status_code, 401
        )
        self.post("login", USER)
        self.assertEqual(self.state()["saved"], [1])
        self.assertEqual(self.state()["bag"], BAG)

    def test_order(self):
        self.post("shopping", dict(bag=BAG, saved=[]))
        self.assertEqual(self.post("order", dict(ORDER, phone="123")).status_code, 400)
        oid = self.post("order", dict(ORDER, total=1)).json["id"]
        self.assertEqual(self.state()["orders"][0]["total"], 898)
        self.assertEqual(self.state()["bag"], [])
        self.assertEqual(self.post("order", ORDER).status_code, 409)
        self.post("logout", {})
        self.post("signup", dict(USER, email="second@example.com"))
        self.assertEqual(self.state()["orders"], [])
        self.assertEqual(self.post("cancel", dict(id=oid)).status_code, 409)
        self.post("login", USER)
        self.assertEqual(self.post("cancel", dict(id=oid)).status_code, 200)
        self.assertEqual(self.state()["orders"][0]["status"], "Cancelled")

    def test_validation(self):
        self.assertEqual(self.client.post("/api/logout", json={}).status_code, 403)
        for change in [dict(qty=0), dict(id=100), dict(size="100"), dict(qty=-3)]:
            self.assertEqual(
                self.post(
                    "shopping", dict(bag=[dict(BAG[0], **change)], saved=[])
                ).status_code,
                400,
            )
        self.assertEqual(
            self.post("shopping", dict(bag=BAG + BAG, saved=[])).status_code, 400
        )

    def test_shipping(self):
        bag = [dict(id=0, size="L", qty=1)]
        self.post("shopping", dict(bag=bag, saved=[0]))
        self.post("order", dict(ORDER, bag=bag))
        self.assertEqual(self.state()["orders"][0]["total"], 1499)
        self.assertEqual(self.state()["saved"], [0])

    def test_frontend(self):
        for path in [
            "/",
            "/static/store.css",
            "/static/store.js",
            "/static/icons.js",
            "/static/font.woff2",
        ] + ["/static/images/p%d.webp" % p["id"] for p in self.state()["products"]]:
            with self.client.get(path) as result:
                self.assertEqual(result.status_code, 200)


if __name__ == "__main__":
    unittest.main()
