using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace Retirada.Banco.Migracoes;

/// <summary>
/// Índices identificados na auditoria de queries (dez/2026):
/// evento_ordem por ordem_id, ordem por carencia_ate (parcial),
/// repasse_credito por creditado_em e resgate por solicitado_em (parcial).
/// </summary>
[DbContext(typeof(MigracaoDbContext))]
[Migration("20261206000000_IndicesPerformance")]
public sealed class IndicesPerformance : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder) =>
        migrationBuilder.Sql(Scripts.Ler("0010_indices_performance.sql"));

    protected override void Down(MigrationBuilder migrationBuilder) =>
        migrationBuilder.Sql("""
            SET search_path = retirada, public;
            DROP INDEX IF EXISTS evento_ordem_ordem_idx;
            DROP INDEX IF EXISTS ordem_carencia_idx;
            DROP INDEX IF EXISTS repasse_credito_creditado_idx;
            DROP INDEX IF EXISTS resgate_situacao_solicitado_idx;
            """);
}
