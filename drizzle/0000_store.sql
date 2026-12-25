CREATE TABLE customers (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
 password_hash TEXT NOT NULL, shopping TEXT NOT NULL DEFAULT '{"bag":[],"saved":[]}'
);
--> statement-breakpoint
CREATE TABLE sessions (
 token_hash TEXT PRIMARY KEY, customer TEXT NOT NULL REFERENCES customers(id), expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE orders (
 id TEXT PRIMARY KEY, customer TEXT NOT NULL REFERENCES customers(id), created INTEGER NOT NULL,
 items TEXT NOT NULL, address TEXT NOT NULL, total INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'Placed'
);
--> statement-breakpoint
CREATE INDEX customer_orders ON orders(customer,created);
--> statement-breakpoint
CREATE TABLE attempts (email TEXT PRIMARY KEY, n INTEGER NOT NULL, started INTEGER NOT NULL);
