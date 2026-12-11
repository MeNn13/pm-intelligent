using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PMIntelligent.Infrastructure.Data.Migrations
{
    /// <inheritdoc />
    public partial class RepositoryConnections : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "repository_connections",
                columns: table => new
                {
                    product_id = table.Column<Guid>(type: "uuid", nullable: false),
                    repository_url = table.Column<string>(type: "text", nullable: false),
                    protected_token = table.Column<string>(type: "text", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("repository_connections_pkey", x => x.product_id);
                    table.ForeignKey(
                        name: "repository_connections_product_id_fkey",
                        column: x => x.product_id,
                        principalTable: "products",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.Sql("""
                INSERT INTO repository_connections (product_id, repository_url, protected_token)
                SELECT product_id, 'https://github.com/' || owner || '/' || repository, protected_token
                FROM github_connections;
                """);

            migrationBuilder.DropTable(name: "github_connections");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                DO $$
                BEGIN
                    IF EXISTS (SELECT 1 FROM repository_connections WHERE repository_url NOT LIKE 'https://github.com/%') THEN
                        RAISE EXCEPTION 'Cannot downgrade while GitLab connections exist.';
                    END IF;
                END;
                $$;
                """);

            migrationBuilder.CreateTable(
                name: "github_connections",
                columns: table => new
                {
                    product_id = table.Column<Guid>(type: "uuid", nullable: false),
                    owner = table.Column<string>(type: "text", nullable: false),
                    protected_token = table.Column<string>(type: "text", nullable: false),
                    repository = table.Column<string>(type: "text", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("github_connections_pkey", x => x.product_id);
                    table.ForeignKey(
                        name: "github_connections_product_id_fkey",
                        column: x => x.product_id,
                        principalTable: "products",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.Sql("""
                INSERT INTO github_connections (product_id, owner, repository, protected_token)
                SELECT product_id, split_part(repository_url, '/', 4), split_part(repository_url, '/', 5), protected_token
                FROM repository_connections;
                """);

            migrationBuilder.DropTable(name: "repository_connections");
        }
    }
}
