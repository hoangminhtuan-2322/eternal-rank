import { project } from '../../../packages/shared/src/config.ts';
export function health() {
  return { status: 'ok', service: 'eternal-rank', version: project.version, phase: 'foundation', database: 'not-configured' } as const;
}
