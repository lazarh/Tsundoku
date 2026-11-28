# Family-scoped multi-user data model

Tsundoku pivoted from a single-user offline Android app to a self-hosted web app; when multi-user support became a requirement, we decided that the unit of data ownership is the **Family**, not the user: every library entity carries a `familyId`, all family members share one library with no per-user data (except the profile display name), and a user belongs to exactly one family in Phase 1. Families are implemented as better-auth organizations, with an Owner inviting members by email.

**Status:** accepted

**Considered Options**

- **Single-user, no auth** — simplest, and a valid reading of the original personal-catalogue spec. Rejected: the user explicitly asked for multi-user with an invitation flow, and retrofitting auth onto a no-auth schema later would touch every table.
- **Per-user libraries with optional sharing** — each user gets a private library; families would be a sharing mechanism on top. Rejected: the requirement describes a shared family library ("first in the family invites the rest"), so per-user isolation is a misfit that doubles every query and UI (ownership vs. visibility).
- **Family-scoped shared library (chosen)** — one library per family, all members see and edit everything. Matches the requirement exactly and keeps the data model one level shallower.

**Consequences**

- Adding *any* user-private data later (per-user wishlists, reading lists, private notes) means a schema change to every affected table — family-sharing is a one-way door at this granularity.
- Book-level attribution ("who added this?") is satisfied by `createdById`; personal profile statistics are derived from it rather than from per-user tables.
- The "exactly one family per user" rule is a Phase 1 simplification; better-auth organizations can support membership in multiple organizations, but the UI and queries would need explicit family context before that can be relaxed.
