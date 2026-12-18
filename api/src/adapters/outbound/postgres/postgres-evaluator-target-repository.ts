import type { Pool } from "pg";
import type { EvaluatorTargetRepository } from "@/application/ports/evaluator-target-repository";
import type { EvaluatorTarget } from "@/domain/evaluator-target";

interface EvaluatorTargetRow {
  experiment_id: string;
  evaluator_name: string;
  target_pass_rate: number;
  updated_by: string | null;
  updated_at: Date | string;
}

const COLUMNS = `experiment_id, evaluator_name, target_pass_rate, updated_by, updated_at`;

export class PostgresEvaluatorTargetRepository implements EvaluatorTargetRepository {
  constructor(private readonly pool: Pool) {}

  async list(experimentId: string): Promise<EvaluatorTarget[]> {
    const { rows } = await this.pool.query<EvaluatorTargetRow>(`SELECT ${COLUMNS} FROM evaluator_targets WHERE experiment_id = $1 ORDER BY evaluator_name ASC`, [experimentId]);
    return rows.map(toTarget);
  }

  async set(experimentId: string, evaluatorName: string, targetPassRate: number, userId: string): Promise<EvaluatorTarget> {
    const { rows } = await this.pool.query<EvaluatorTargetRow>(
      `INSERT INTO evaluator_targets (experiment_id, evaluator_name, target_pass_rate, updated_by)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (experiment_id, evaluator_name)
       DO UPDATE SET target_pass_rate = EXCLUDED.target_pass_rate, updated_by = EXCLUDED.updated_by, updated_at = now()
       RETURNING ${COLUMNS}`,
      [experimentId, evaluatorName, targetPassRate, userId],
    );
    return toTarget(rows[0]!);
  }

  async remove(experimentId: string, evaluatorName: string): Promise<boolean> {
    const result = await this.pool.query(`DELETE FROM evaluator_targets WHERE experiment_id = $1 AND evaluator_name = $2`, [experimentId, evaluatorName]);
    return (result.rowCount ?? 0) > 0;
  }
}

function toTarget(row: EvaluatorTargetRow): EvaluatorTarget {
  return {
    experimentId: row.experiment_id,
    evaluatorName: row.evaluator_name,
    targetPassRate: row.target_pass_rate,
    updatedBy: row.updated_by,
    updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : row.updated_at,
  };
}
