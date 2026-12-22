# License compatibility for the multi-AI workspace study

This is a new 2026-12-21 study. It is not one of the unmodified notes copied into this folder on 2026-12-15.

ContextBridge is MIT. This page records the license of each cloned repository at the inspected commit. It is not a legal opinion. No source from these repositories was copied into ContextBridge.

Clones live in the isolated directory `.tmp/multi-ai-workspace-research/repos/`. That directory is gitignored.

## Summary

| Repository | Commit | License | Compatible with MIT ContextBridge? | Copy source now? |
| --- | --- | --- | --- | --- |
| [cccnam5158/sync-multi-chat](https://github.com/cccnam5158/sync-multi-chat) | `4eeb24dd29c8aeacab552c24b72cb5b381257e35` | PolyForm Noncommercial 1.0.0 | No. Noncommercial only. | No |
| [TED-H-com/multi-ai-chat](https://github.com/TED-H-com/multi-ai-chat) | `ed7953d0d634caf148376e89a432222f32cc44b7` | MIT, copyright 2026 Theodore Huang | Yes, if the notice is kept | Not yet. Techniques may be adapted later. |
| [sotger/allai-chat](https://github.com/sotger/allai-chat) | `e023d28b3ff605e3c2a14b86c41fae7dc362b069` | MIT, copyright 2026 Sakthi Kuppan and 2026 sotger | Yes, if the notice is kept | Not yet. Cookie-import paths stay out. |
| [chathub-dev/chathub](https://github.com/chathub-dev/chathub) | `852efba00ca7f2888093510b3add33f3ee01dc9b` | GNU GPL v3 | No. GPL would relicense a combined work. | No |
| [afumu/openteam](https://github.com/afumu/openteam) | `ac77aba6b154bfefbf966c1a88f97a4e3f7746b0` | PolyForm Noncommercial 1.0.0 | No. Noncommercial only. | No |
| [RaheesAhmed/Council](https://github.com/RaheesAhmed/Council) | `92845be5e8c1c30e2012c59fc51008aaaf11572e` | MIT, copyright 2026 Rahees Ahmed | Yes, if the notice is kept | Not yet. Send-click path stays out. |
| [mem0ai/mem0](https://github.com/mem0ai/mem0) | `01e71093f862b7a76d83384433f7be3a955da06e` | Apache-2.0 | Yes, with Apache notice and NOTICE rules | Not yet. Model and telemetry paths stay out. |
| [mem0ai/mem0-chrome-extension](https://github.com/mem0ai/mem0-chrome-extension) | `54a882ab6f2534006431c5e6b5c5c597db2a0236` | MIT, copyright 2024 Deshraj Yadav | Yes, if the notice is kept | Not yet. Cloud Mem0 path stays out. |
| [mem0ai/openmemory](https://github.com/mem0ai/openmemory) | `2df78cc48e5f688a771fee5b39899325accc2450` | Root MIT, copyright 2026 Howard Gil. Archived server Apache-2.0. | Mixed. CLI MIT; archive Apache-2.0. | No. CLI reads `~/.claude` and `~/.codex`. |
| [OpenTech-Lab/openmemory](https://github.com/OpenTech-Lab/openmemory) | `a8bee913980c3223ed5bba21113db28d274f7929` | MIT, copyright 2026 OpenTech Lab | Yes, if the notice is kept | No. Credential and model paths stay out. |

## Rules used

- MIT and Apache-2.0 can be studied and, later, adapted with attribution.
- GPL-3.0 cannot be copied into this MIT tree.
- PolyForm Noncommercial cannot be copied into a product that may be used commercially.
- License compatibility is not the same as product compatibility. A MIT file that presses Send, reads cookies, or calls `/backend-api` is still incompatible with ContextBridge rules.
- The experiments in `experiments/workspace-v2/` are original code. They do not import these clones.

## Adaptation rule

If a later change ports MIT or Apache-2.0 code, the file keeps the original copyright, and `THIRD_PARTY_NOTICES.md` records the repository, commit, and files. That step has not been taken.
