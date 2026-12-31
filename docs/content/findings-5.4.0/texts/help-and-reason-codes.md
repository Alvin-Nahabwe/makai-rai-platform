# The document help lines and reason codes of content 5.4.0

## Document help lines

| Document | Help line |
|---|---|
| data_card | You can use this as the description of the data in a data transfer agreement, or as dataset documentation for a conference or repository. Check what the person asking for it needs. |
| model_card | You can paste this into a model card on a repository such as Hugging Face, or use it to answer a conference or journal checklist. It can help with a regulator's technical file, but it is not one. |
| mitigation_plan | You can use this where a protocol, a data protection impact assessment or a funder asks for the risks and the measures against them. It is not a complete impact assessment by itself. It covers one stage. Its findings and accepted risks are only those recorded for that stage, so other risks may be missing. If you seal the stage again later, the new plan can go with an annual renewal or an amendment. The platform does not estimate likelihood or impact, or ask whether the use of the data is necessary and in proportion: if your template asks for them, add them outside the platform. |

## Reason codes

| Code | Status | Label | Use it when | The reason must say |
|---|---|---|---|---|
| `na_no_personal_data` | not_applicable | No personal data is involved | The project holds no information that could identify a person. | Say how you know: which data you checked. |
| `na_no_people_affected` | not_applicable | The system makes no decisions or predictions about people | Its outputs are about things (roads, weather) and no person is judged by them. | Say who uses the outputs, and why no person is affected. Use carefully: a crop model's errors still fall on farmers. |
| `na_no_deployment` | not_applicable | The system will not be used beyond the research study | Practices for using and monitoring a model that will never be deployed. | Say what would change this, for example a plan to hand the model to a ministry. |
| `na_not_this_kind_of_system` | not_applicable | Does not apply to this kind of system or method | For example, no labels exist, so label quality does not apply; or the system is rule-based. | Say what kind of system it is. |
| `na_other` | not_applicable | Other | None of the above. | Say why the practice does not apply. |
| `ny_planned_later` | not_yet | Planned for a later point in the project | The practice belongs to a later step, for example monitoring before deployment. | Say when it is planned. |
| `ny_awaiting_ethics` | not_yet | Waiting for an ethics or regulatory decision | A committee or regulator must decide first. | Say which body, and when you applied. |
| `ny_awaiting_data_access` | not_yet | Waiting for data or data-access approval | The data, or permission to use it, has not arrived. | Say which organisation or office you are waiting for, and for what. |
| `ny_awaiting_partner` | not_yet | Waiting for a partner or another team | Someone outside the team must act first. | Say who has to act first, by role. |
| `ny_needs_resources` | not_yet | Needs money, computing or staff time the project does not have | The team knows how but cannot pay for it or staff it now. | Say what is missing. |
| `ny_needs_skills` | not_yet | Needs skills or guidance the team does not have yet | The team does not yet know how. Where there are suggestions, templates or notebooks, they are aimed at this case. | Say what the team needs to learn. |
| `ny_first_considered` | not_yet | Not considered before this record | The question raised something the team had not thought about. | You can say the question was new to your team, then say what you will do next. |
| `ny_other` | not_yet | Other | None of the above. | Say why the practice is not yet in place. |

Batch `help-and-reason-codes` sha256: `ec52348cd39919bd88e0264c94ca5881cebc764939d147f3db6af0b7c2488063`
