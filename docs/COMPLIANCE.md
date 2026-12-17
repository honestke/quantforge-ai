# Compliance and safety principles

These principles shape the code. They are not legal advice. Get legal review in each jurisdiction before launching any execution, copy-trading or managed service.

## Separate service types

| Service | What it is | Typical regulatory exposure |
| --- | --- | --- |
| Strategy software licence | The user buys or downloads a tool and runs it | Low; consumer and software law |
| Automated execution of the user's own robot | The user activates software on their own account | Low to moderate |
| Copy trading | A provider's trades are mirrored onto followers' accounts | Often regulated as portfolio management or investment advice (for example ESMA guidance in the EU, the FCA in the UK, the CMA in Kenya) |
| Authorised strategy provider | A provider executes a named strategy on the user's account | Likely regulated; licence needed in many places |
| Discretionary management | A manager trades as they see fit | Requires an investment-management licence. **Not offered.** |

Copy trading and managed execution stay disabled by configuration until this review is done for the user's jurisdiction.

## Rules enforced in code

- No connector exposes withdrawal, transfer or ownership operations.
- Nothing moves from testing to live on its own. Live needs the owner's authorisation, an acknowledged disclosure, and an expiry date.
- Every order passes the owner's risk limits. Providers cannot raise them.
- Emergency stop is always available.
- Performance records carry an evidence level. Broker-verified records cannot be edited.
- Rankings are risk-adjusted, never by return alone.
- Market news and AI output keep reported facts separate from interpretation. AI output is never presented as a guaranteed outcome.
- The Quantum Lab labels classical simulation as classical and makes no claim of a trading advantage without evidence.

## Data and credentials

- Broker passwords are never collected.
- API keys and tokens are encrypted at rest and never returned to the browser.
- Account numbers are masked in the UI.
- Calendar and news data come from licensed or permitted sources only. Nothing is scraped.
