"""AS trends storefront. Run python app.py and open http://127.0.0.1:5000."""

import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import sqlite3
import time
import uuid

import click
from flask import Flask, g, request, send_file
from werkzeug.security import generate_password_hash, check_password_hash
from werkzeug.exceptions import HTTPException

ROOT = Path(__file__).resolve().parent
PRODUCTS = {p["id"]: p for p in json.loads((ROOT / "catalog.json").read_text())}
EXPIRY = 7 * 86400
app = Flask(__name__)
app.config.update(
    MAX_CONTENT_LENGTH=32768,
    DATABASE=os.getenv("STORE_DB", str(ROOT / "instance" / "store.db")),
)
(ROOT / "instance").mkdir(exist_ok=True)


def db():
    if "db" not in g:
        g.db = sqlite3.connect(app.config["DATABASE"], timeout=10)
        g.db.row_factory = sqlite3.Row
        g.db.execute("PRAGMA foreign_keys=ON")
    return g.db


@app.teardown_appcontext
def close(_):
    if "db" in g:
        g.db.close()


def init_db():
    with app.app_context():
        if (
            not db()
            .execute(
                "SELECT 1 FROM sqlite_master WHERE type='table' AND name='customers'"
            )
            .fetchone()
        ):
            db().executescript(
                "BEGIN;\n" + (ROOT / "drizzle/0000_store.sql").read_text() + "\nCOMMIT;"
            )
        db().executescript("""
        CREATE TABLE IF NOT EXISTS admins (
          id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS admin_sessions (
          token_hash TEXT PRIMARY KEY, admin TEXT NOT NULL REFERENCES admins(id), expires INTEGER NOT NULL
        );
        """)


init_db()


def now():
    return int(time.time())


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def field(data, key, minimum=1, maximum=100, pattern=None):
    x = data.get(key)
    if not isinstance(x, str) or not minimum <= len(x.strip()) <= maximum:
        raise ValueError("Check your " + key + " and try again.")
    if pattern and not re.fullmatch(pattern, x.strip()):
        raise ValueError("Please enter a valid " + key + ".")
    return x.strip()


def shopping(data):
    bag, saved = data.get("bag"), data.get("saved")
    if (
        not isinstance(bag, list)
        or len(bag) > 60
        or not isinstance(saved, list)
        or any(type(i) is not int or i not in PRODUCTS for i in saved)
    ):
        raise ValueError("Please check your bag and saved items.")
    clean, seen = [], set()
    for row in bag:
        if not isinstance(row, dict):
            raise ValueError("Invalid item.")
        i, size, qty = row.get("id"), row.get("size"), row.get("qty")
        if type(i) is not int or i not in PRODUCTS:
            raise ValueError("Unknown product.")
        sizes = (
            ["28", "30", "32", "34", "36", "38"]
            if PRODUCTS[i]["category"] == "Jeans"
            else ["S", "M", "L", "XL", "XXL"]
        )
        if (
            size not in sizes
            or type(qty) is not int
            or not 1 <= qty <= 10
            or (i, size) in seen
        ):
            raise ValueError("Check the sizes and quantities in your bag.")
        clean.append(dict(id=i, size=size, qty=qty))
        seen.add((i, size))
    return dict(bag=clean, saved=list(dict.fromkeys(saved)))


@app.before_request
def authorize():
    if request.path.startswith("/admin-api/"):
        if request.method != "GET" and (
            request.headers.get("X-Store") != "as" or not request.is_json
        ):
            return {"error": "Request rejected."}, 403
        g.admin_token = digest(request.cookies.get("as_admin", ""))
        g.admin = db().execute(
            "SELECT a.* FROM admins a JOIN admin_sessions s ON a.id=s.admin WHERE token_hash=? AND expires>?",
            (g.admin_token, now()),
        ).fetchone()
        if not g.admin and request.path != "/admin-api/login":
            return {"error": "Please log in again."}, 401
    if request.path.startswith("/api/"):
        if request.method != "GET" and (
            request.headers.get("X-Store") != "as" or not request.is_json
        ):
            return {"error": "Request rejected."}, 403
        g.token = digest(request.cookies.get("as_session", ""))
        g.user = (
            db()
            .execute(
                """SELECT c.* FROM customers c JOIN sessions s
           ON c.id=s.customer WHERE token_hash=? AND expires>?""",
                (g.token, now()),
            )
            .fetchone()
        )
        if not g.user and request.path not in (
            "/api/state",
            "/api/login",
            "/api/signup",
            "/api/logout",
        ):
            return {"error": "Please log in again."}, 401


@app.after_request
def headers(response):
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "same-origin"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'"
    )
    if request.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.errorhandler(ValueError)
def invalid(error):
    return {"error": str(error)}, 400


@app.errorhandler(HTTPException)
def http_error(error):
    return {"error": error.description}, error.code


def body():
    data = request.get_json()
    if not isinstance(data, dict):
        raise ValueError("Invalid request.")
    return data


@app.get("/")
def home():
    return app.send_static_file("index.html")


@app.get("/admin")
def admin_page():
    return app.send_static_file("admin.html")


@app.get("/product-image/<int:product_id>")
def product_image(product_id):
    path = ROOT / "static" / "images" / f"p{product_id}.webp"
    if not path.is_file():
        path = ROOT / "static" / "images" / "p0.webp"
    return send_file(path, mimetype="image/webp", conditional=True)


@app.post("/admin-api/login")
def admin_login():
    data = body()
    username = field(data, "username", 3, 80).lower()
    password = data.get("password")
    admin = db().execute("SELECT * FROM admins WHERE username=?", (username,)).fetchone()
    if not admin or not isinstance(password, str) or not check_password_hash(admin["password_hash"], password):
        return {"error": "Username or password is incorrect."}, 401
    token = secrets.token_urlsafe(32)
    db().execute("DELETE FROM admin_sessions WHERE expires<=? OR token_hash=?", (now(), g.admin_token))
    db().execute("INSERT INTO admin_sessions VALUES(?,?,?)", (digest(token), admin["id"], now() + EXPIRY))
    db().commit()
    response = app.json.response(ok=True)
    response.set_cookie("as_admin", token, httponly=True, samesite="Strict", max_age=EXPIRY,
                        secure=request.is_secure or os.getenv("STORE_HTTPS") == "1")
    return response


@app.post("/admin-api/logout")
def admin_logout():
    db().execute("DELETE FROM admin_sessions WHERE token_hash=?", (g.admin_token,))
    db().commit()
    response = app.json.response(ok=True)
    response.delete_cookie("as_admin")
    return response


@app.get("/admin-api/state")
def admin_state():
    orders = db().execute("""SELECT o.*, c.name AS customer_name, c.email AS customer_email
        FROM orders o JOIN customers c ON c.id=o.customer ORDER BY o.created DESC""").fetchall()
    return dict(products=list(PRODUCTS.values()), orders=[dict(
        id=o["id"], created=o["created"], total=o["total"], items=json.loads(o["items"]),
        address=json.loads(o["address"]), status=o["status"], customer=o["customer_name"], email=o["customer_email"]
    ) for o in orders])


@app.post("/admin-api/order-status")
def admin_order_status():
    data = body()
    oid = field(data, "id", 1, 80)
    status = data.get("status")
    if status not in ("Placed", "Shipped", "Delivered", "Cancelled"):
        raise ValueError("Choose a valid order status.")
    with db():
        result = db().execute("UPDATE orders SET status=? WHERE id=?", (status, oid))
    if not result.rowcount:
        return {"error": "Order not found."}, 404
    return dict(ok=True)


@app.post("/admin-api/product")
def admin_product():
    data = body()
    if data.get("action") == "create":
        name = field(data, "name", 2, 100)
        category = field(data, "category", 2, 40)
        if category not in ("Shirts", "T-Shirts", "Jeans", "Jackets"):
            raise ValueError("Choose a valid category.")
        color = field(data, "color", 2, 60)
        detail = field(data, "detail", 8, 500)
        price = data.get("price")
        if type(price) is not int or not 1 <= price <= 1000000:
            raise ValueError("Enter a valid price in rupees.")
        mrp = data.get("mrp")
        if mrp not in (None, "") and (type(mrp) is not int or mrp <= price or mrp > 1000000):
            raise ValueError("MRP must be higher than the selling price.")
        pid = max(PRODUCTS, default=-1) + 1
        product = dict(id=pid, name=name, color=color, category=category, price=price, detail=detail, new=True)
        if mrp not in (None, ""):
            product["mrp"] = mrp
        products = [*PRODUCTS.values(), product]
        (ROOT / "catalog.json").write_text(json.dumps(products, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        PRODUCTS[pid] = product
        return dict(ok=True, product=product)
    try:
        pid = int(data.get("id"))
    except (TypeError, ValueError):
        raise ValueError("Choose a valid product.")
    if pid not in PRODUCTS:
        return {"error": "Product not found."}, 404
    name = field(data, "name", 2, 100)
    category = field(data, "category", 2, 40)
    color = field(data, "color", 2, 60)
    detail = field(data, "detail", 8, 500)
    price = data.get("price")
    if type(price) is not int or not 1 <= price <= 1000000:
        raise ValueError("Enter a valid price in rupees.")
    product = dict(PRODUCTS[pid], name=name, category=category, color=color, detail=detail, price=price)
    products = [product if p["id"] == pid else p for p in PRODUCTS.values()]
    (ROOT / "catalog.json").write_text(json.dumps(products, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    PRODUCTS.clear()
    PRODUCTS.update({p["id"]: p for p in products})
    return dict(ok=True, product=product)


@app.cli.command("create-admin")
@click.option("--username", prompt=True)
@click.option("--password", prompt=True, hide_input=True, confirmation_prompt=True)
def create_admin(username, password):
    """Create or reset the local admin account."""
    username = username.strip().lower()
    if len(username) < 3 or len(password) < 12:
        raise click.ClickException("Use a username of at least 3 characters and password of at least 12 characters.")
    existing = db().execute("SELECT id FROM admins WHERE username=?", (username,)).fetchone()
    if existing:
        db().execute("UPDATE admins SET password_hash=? WHERE username=?", (generate_password_hash(password), username))
        click.echo("Admin password updated.")
    else:
        db().execute("INSERT INTO admins VALUES(?,?,?)", (str(uuid.uuid4()), username, generate_password_hash(password)))
        click.echo("Admin created.")
    db().commit()


@app.get("/api/state")
def state():
    user = g.user
    if not user:
        return dict(products=list(PRODUCTS.values()), user=None)
    orders = (
        db()
        .execute(
            "SELECT * FROM orders WHERE customer=? ORDER BY created DESC, rowid DESC",
            (user["id"],),
        )
        .fetchall()
    )
    history = [
        dict(
            id=r["id"],
            created=r["created"],
            total=r["total"],
            items=json.loads(r["items"]),
            address=json.loads(r["address"]),
            status=r["status"],
        )
        for r in orders
    ]
    return dict(
        products=list(PRODUCTS.values()),
        user=dict(name=user["name"], email=user["email"]),
        orders=history,
        **json.loads(user["shopping"]),
    )


@app.post("/api/signup")
@app.post("/api/login")
def account():
    data = body()
    email = field(data, "email", 5, 254, r"[^@\s]+@[^@\s]+\.[^@\s]+").lower()
    password = data.get("password")
    if not isinstance(password, str) or not 8 <= len(password) <= 128:
        raise ValueError("Use a password with 8–128 characters.")
    if request.path.endswith("signup"):
        name = field(data, "name", 2, 60)
        uid = str(uuid.uuid4())
        try:
            db().execute(
                "INSERT INTO customers(id,name,email,password_hash) VALUES(?,?,?,?)",
                (uid, name, email, generate_password_hash(password)),
            )
        except sqlite3.IntegrityError:
            return {
                "error": "An account with this email already exists. Please log in."
            }, 409
    else:
        with db():
            db().execute("DELETE FROM attempts WHERE started<=?", (now() - 600,))
            db().execute(
                """INSERT INTO attempts VALUES(?,1,?)
                 ON CONFLICT(email) DO UPDATE SET n=n+1""",
                (email, now()),
            )
        if (
            db()
            .execute("SELECT n FROM attempts WHERE email=?", (email,))
            .fetchone()["n"]
            > 10
        ):
            return {"error": "Too many attempts. Try again in ten minutes."}, 429
        user = (
            db().execute("SELECT * FROM customers WHERE email=?", (email,)).fetchone()
        )
        if not user or not check_password_hash(user["password_hash"], password):
            return {"error": "Email or password is incorrect."}, 401
        uid = user["id"]
        db().execute("DELETE FROM attempts WHERE email=?", (email,))
    token = secrets.token_urlsafe(32)
    db().execute(
        "DELETE FROM sessions WHERE expires<=? OR token_hash=?", (now(), g.token)
    )
    db().execute(
        "INSERT INTO sessions VALUES(?,?,?)", (digest(token), uid, now() + EXPIRY)
    )
    db().commit()
    response = app.json.response(ok=True)
    response.set_cookie(
        "as_session",
        token,
        httponly=True,
        samesite="Lax",
        max_age=EXPIRY,
        secure=request.is_secure or os.getenv("STORE_HTTPS") == "1",
    )
    return response


@app.post("/api/logout")
def logout():
    db().execute("DELETE FROM sessions WHERE token_hash=?", (g.token,))
    db().commit()
    response = app.json.response(ok=True)
    response.delete_cookie("as_session")
    return response


@app.post("/api/shopping")
def save():
    data = shopping(body())
    db().execute(
        "UPDATE customers SET shopping=? WHERE id=?", (json.dumps(data), g.user["id"])
    )
    db().commit()
    return dict(ok=True)


@app.post("/api/order")
def order():
    data = body()
    address = dict(
        name=field(data, "name", 2, 60),
        phone=field(data, "phone", 10, 10, r"[6-9][0-9]{9}"),
        street=field(data, "street", 5, 180),
        city=field(data, "city", 2, 60),
        state=field(data, "state", 2, 60),
        pincode=field(data, "pincode", 6, 6, r"[1-9][0-9]{5}"),
    )
    cart = shopping(json.loads(g.user["shopping"]))
    if not cart["bag"] or data.get("bag") != cart["bag"]:
        return {"error": "Your bag changed. Refresh and check it before ordering."}, 409
    items = [
        dict(**r, price=PRODUCTS[r["id"]]["price"], name=PRODUCTS[r["id"]]["name"])
        for r in cart["bag"]
    ]
    subtotal = sum(i["price"] * i["qty"] for i in items)
    total = subtotal + (0 if subtotal >= 1499 else 99)
    oid = "AS-" + secrets.token_hex(5).upper()
    cart["bag"] = []
    with db():
        changed = db().execute(
            "UPDATE customers SET shopping=? WHERE id=? AND shopping=?",
            (json.dumps(cart), g.user["id"], g.user["shopping"]),
        )
        if not changed.rowcount:
            return {"error": "Your bag changed. Please refresh."}, 409
        db().execute(
            "INSERT INTO orders(id,customer,created,items,address,total) VALUES(?,?,?,?,?,?)",
            (oid, g.user["id"], now(), json.dumps(items), json.dumps(address), total),
        )
    return dict(id=oid)


@app.post("/api/cancel")
def cancel():
    oid = field(body(), "id")
    with db():
        result = db().execute(
            "UPDATE orders SET status='Cancelled' WHERE id=? AND customer=? AND status='Placed'",
            (oid, g.user["id"]),
        )
    if not result.rowcount:
        return {"error": "This order cannot be cancelled."}, 409
    return dict(ok=True)


@app.cli.command("orders")
def list_orders():
    for row in db().execute("SELECT * FROM orders ORDER BY created DESC"):
        click.echo(dict(row))


@app.cli.command("advance")
@click.argument("order_id")
def advance(order_id):
    with db():
        result = db().execute(
            """UPDATE orders SET status=CASE status WHEN 'Placed' THEN 'Shipped'
              ELSE 'Delivered' END WHERE id=? AND status IN ('Placed','Shipped')""",
            (order_id,),
        )
    click.echo("Updated." if result.rowcount else "No eligible order found.")


if __name__ == "__main__":
    from waitress import serve
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=int(os.getenv("PORT", "5000")))
    parser.add_argument("--host", default=os.getenv("HOST", "127.0.0.1"))
    parser.add_argument("--strictPort", action="store_true")
    parser.add_argument("--open", action="store_true")
    args = parser.parse_args()
    print(f"Open http://{args.host}:{args.port}", flush=True)
    if args.open:
        from threading import Timer
        import webbrowser

        Timer(1.0, webbrowser.open, args=(f"http://127.0.0.1:{args.port}",)).start()
    serve(app, host=args.host, port=args.port)
