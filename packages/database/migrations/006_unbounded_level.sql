ALTER TABLE er.progression DROP CONSTRAINT progression_exp_check;
-- @split
ALTER TABLE er.progression ADD CONSTRAINT progression_exp_check CHECK(exp BETWEEN 0 AND 9007199254740991);
-- @split
-- Preserve old level and fractional progress; no loss of allocated attributes.
WITH previous AS (
 SELECT character_id,exp,LEAST(99,floor(sqrt(exp::numeric/100))::int) AS n FROM er.progression
), curve AS (
 SELECT character_id,exp,n,100::bigint*n*n AS old_base,100::bigint*(2*n+1) AS old_span,
 100::bigint*n*n+2*greatest(0,n-9)::bigint^3 AS new_base,
 100::bigint*(n+1)*(n+1)+2*greatest(0,n-8)::bigint^3 AS new_next
 FROM previous
)
UPDATE er.progression p SET exp=(c.new_base+floor((c.exp-c.old_base)*(c.new_next-c.new_base)/c.old_span))::bigint
FROM curve c WHERE p.character_id=c.character_id;
-- @split
INSERT INTO er.schema_migrations(version) VALUES(6);
