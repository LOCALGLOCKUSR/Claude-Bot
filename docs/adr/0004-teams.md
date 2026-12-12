# ADR 0004: Teams are orchestrated by the app
Status: accepted.
Decision: the app runs three steps itself (manager plan as JSON, members with two in parallel, manager synthesis) instead of using Claude Code subagents.
Why: works the same with a plan or an API key, every step is visible and stoppable, and no tool has to be enabled.
Limits: one round per mission, members do not talk to each other, at most 6 members. A reply that is not valid plan JSON is shown as the manager's direct answer.
