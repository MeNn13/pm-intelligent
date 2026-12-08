CREATE TABLE employees (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    issuer text NOT NULL,
    subject text NOT NULL,
    UNIQUE (issuer, subject)
);

CREATE TABLE products (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL
);

CREATE TABLE product_memberships (
    employee_id uuid NOT NULL REFERENCES employees(id),
    product_id uuid NOT NULL REFERENCES products(id),
    role text NOT NULL CHECK (role IN ('reader', 'editor', 'admin')),
    PRIMARY KEY (employee_id, product_id)
);
