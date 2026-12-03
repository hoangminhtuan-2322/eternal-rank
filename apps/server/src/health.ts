import { project } from '../../../packages/shared/src/config.ts';
export function health(configured=false){
 return {status:'ok',service:'eternal-rank',version:project.version,phase:'account-database',database:configured?'configured':'not-configured'} as const;
}
