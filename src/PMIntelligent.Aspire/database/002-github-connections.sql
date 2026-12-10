CREATE TABLE IF NOT EXISTS github_connections (
    product_id uuid PRIMARY KEY REFERENCES products(id),
    owner text NOT NULL,
    repository text NOT NULL,
    protected_token text NOT NULL
);
