# Work plan

- [x] `how` over the affected subsystem. Greenfield exception applies. The workspace held only Git metadata; HTML and CSS now define the UI but no capture behavior exists.
- [ ] `architect` for parallel design exploration.
- [x] Write the throughput checkpoint as four todo items.
  - Blocking first steps. Research the traditional workflow and choose the session state before implementation.
  - Independent workstreams. Two isolated design sketches; implementation has one owner; research and setup documentation remain with the lead.
  - Shared mutable state. One controller owns camera and session state. Design candidates write separate temporary files.
  - Smallest safe decomposition. One implementation worker owns the capture loop and renderer together to keep cancellation and output consistent.
- [ ] Delegate code-writing to a subagent.
- [ ] Verify on the matching surface.
- [ ] Rebase into small, ordered commits. Skip: no existing commit stack or requested delivery branch.
- [ ] If the design is contested, `interrogate` before shipping. Skip unless competing evidence remains unresolved.
- [ ] Run **Opening a PR**. Skip: local prototype delivery; no remote or PR request established.

## Architecture

- [x] Ground. Greenfield; no surrounding subsystem to integrate.
- [ ] Sketch.
- [ ] Agree. Proceed by default without a user gate.
- [ ] Implement.
- [ ] Scrap. Only if repeated implementation friction invalidates the design.

## Design comparison

- [x] Frame. Deliver two sketches. Criteria: complete booth loop, cancellation safety, preview/export consistency, camera isolation, maintenance cost.
- [ ] Fan out.
- [ ] Cross-judge.
- [ ] Pick.
- [ ] Graft.
- [ ] Verify.
