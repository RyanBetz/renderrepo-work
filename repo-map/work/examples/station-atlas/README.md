# Station atlas fixture

This is a harmless sample project for the RenderRepo handoff demo. It is not application source.

`stations.csv` lists station identifiers and display names. One display name is wrong on purpose.

| id | expected name |
| --- | --- |
| north | North Terminal |
| south | South Terminal |

A worker verifying station names should compare the CSV with this table, record evidence, and submit a result. `node check.mjs` in this directory fails until both names match. **Draft legend** has no prerequisites and can proceed beside name verification. **Publish the map** stays blocked until both of those tasks are approved.

RenderRepo stores task state. It does not edit this fixture. The deterministic demo leaves these files unchanged. A coding agent may edit a copy in its own workspace; that remains the agent's responsibility. See the [live coding-agent workflow](../../docs/LIVE.md).
