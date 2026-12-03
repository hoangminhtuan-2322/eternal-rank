export const scopes=['owner','moderator','auditor'] as const;
export type AdminScope=typeof scopes[number];
export const reasons=['rule_violation','security_review','appeal_resolved','staff_assignment','staff_removal'] as const;
export type AdminReason=typeof reasons[number];
export function canManage(scope:AdminScope,action:'players'|'status'|'staff'|'invites'|'audit'|'overview'){return action==='overview'||scope==='owner'||scope==='moderator'&&(action==='players'||action==='status');}
export function validReason(action:'suspend'|'restore'|'grant'|'remove',reason:unknown){return action==='suspend'?(reason==='rule_violation'||reason==='security_review'):action==='restore'?reason==='appeal_resolved':action==='grant'?reason==='staff_assignment':reason==='staff_removal';}
