---
title: Chapter 6 · Identity, secrets, security posture and governance
track: Azure Services Field Guide
date: 2026-12-02
summary: When Horizon Learn's first enterprise buyer sends a 140-question security questionnaire, HorizonCloud chooses and configures its identity, secrets, posture and governance services, covering Microsoft Entra ID, Entra External ID and the end of sale of Azure AD B2C, system- and user-assigned managed identities with workload identity federation, Azure Key Vault with RBAC by default from API 2026-02-01 and the 2027-02-27 control-plane API retirement, Managed HSM, Defender for Cloud plans, Azure Policy, and Microsoft Purview after the retirement of its data governance features.
---

## In short

This chapter covers the seven services that answer four questions every auditor, customer and attacker will ask about your Azure estate:

1. **Who are you?** That is identity for people. **Microsoft Entra ID** handles your staff, admins and partners. **Microsoft Entra External ID** handles your customers. Azure AD B2C, its predecessor for customers, has been closed to new customers since **1 May 2025**.
2. **What runs as whom?** That is identity for workloads. **Managed identities** give every app, function and pipeline an identity with no secret to leak. **Workload identity federation** extends that to GitHub Actions, Kubernetes pods and other clouds.
3. **Which secrets still have to exist, and where do they live?** **Azure Key Vault**. New vaults default to **Azure RBAC** from control-plane API **2026-02-01**, and every older control-plane API version retires on **27 February 2027**. **Managed HSM** is the single-tenant option when a regulator or customer wants keys in hardware you control.
4. **Is everything configured safely, and do you know where the sensitive data is?**
   - **Microsoft Defender for Cloud** measures posture and protects workloads.
   - **Azure Policy** enforces the rules before a bad resource exists.
   - **Microsoft Purview** labels, protects and audits sensitive data. Its **data governance** half (Unified Catalog and Data Map) is **retiring**: Microsoft announced this on **12 November 2026**, and end of support is **12 November 2027**. Data governance moves to the **Fabric OneLake catalog**. Purview's information protection, DLP and compliance solutions stay.

For each service you get the same six points: what it is, when to use it, a production checklist, a reference architecture, configuration in `az` CLI and Bicep, and field notes. This is the breadth chapter. The protocol internals live in the Security and Identity track, and governance as code lives in the Azure Infrastructure track. Every section links to them.

```mermaid
flowchart LR
  subgraph people["Who are you"]
    ent["Microsoft Entra ID<br/>staff, admins, partners"]
    ext["Entra External ID<br/>customers"]
  end
  subgraph work["What runs as whom"]
    mi["Managed identities<br/>and federated credentials"]
  end
  subgraph secrets["Secrets that must exist"]
    kv["Key Vault"]
    hsm["Managed HSM"]
  end
  subgraph posture["Safe config and sensitive data"]
    pol["Azure Policy<br/>prevent"]
    def["Defender for Cloud<br/>detect and protect"]
    pur["Microsoft Purview<br/>label, DLP, audit"]
  end
  ent --> mi
  ext --> mi
  mi --> kv
  kv --> hsm
  pol --> def
  def --> pur
  mi --> pol
```

## The business problem

Tuesday, 08:50. Pushpa forwards an email with the subject line "Vendor security assessment: please complete within 15 working days". The attachment is a spreadsheet with 140 rows and a column headed **Evidence**. Her note on top says only: "This is the pilot. Can we answer it honestly?" Nobody in the Manchester office is sure. That's the honest answer, and it's the starting point of this chapter.

It is month 6. Horizon Learn, HorizonCloud's video learning product, has just won its first enterprise pilot. A large UK insurer wants to put 8,000 employees through compliance training on the platform. The pilot is worth about £180,000 a year (illustrative), and Pushpa Hardikar, the founder and CEO, has already told the board.

Then the buyer's security team sends a questionnaire with 140 questions. A few of them:

- *Do your staff sign in with phishing-resistant MFA, and is privileged access time-bound?*
- *How do your learners and customers sign in, and can you delete a learner's account on request?*
- *Are any credentials stored in application code or configuration?*
- *Where are encryption keys held, who can delete them, and can deletion be reversed?*
- *What is your current cloud security posture score, and who is alerted to threats?*
- *How do you prevent insecure resources from being deployed?*
- *How do you classify and protect personal data, including data used with AI tools?*

Kaustubh Dhavale, the CTO, forwards it to you with one line: "Tell me which services we use for each of these, configured how, and by when."

Sanika Barve, the security engineer, spends two days looking at what exists today. Her findings are not unusual for a six-month-old start-up. They are exactly what happens when people move fast before there are standards.

1. **Staff sign-in.** Everyone uses Entra ID with MFA, but through push notifications and SMS. Four people hold permanent Owner on the production subscriptions. There is no break-glass account.
2. **Customer sign-in.** Horizon Shop's customers sign in through a home-grown username and password table in Azure SQL. Mangesh Ingle built it in month 2. He had followed an old Azure AD B2C tutorial, found that he couldn't create a new B2C tenant, and wrote his own rather than block the launch. The code he wrote is careful (it uses Argon2id), but the company now owns password resets, lockouts and breach response for 40,000 shoppers.
3. **Secrets.** The Horizon Learn video-processing Function reads a Storage account key from an app setting. Three other apps have connection strings in their configuration.
4. **Key Vault.** There is one vault, `kv-hzn-shared-prod-uks`. It was created from a 2023 Bicep sample. It uses access policies, purge protection is off, and the template pins a control-plane API version that retires in February 2027.
5. **Posture.** Defender for Cloud is on its free tier, and nobody has looked at the secure score. Nobody receives its alerts.
6. **Guardrails.** No Azure Policy is assigned beyond the defaults. One Storage account allows anonymous blob read.
7. **Data.** Manasi Gore, the data and AI lead, had started cataloguing Horizon Insights in the Purview Unified Catalog in month 4. On 12 November 2026 a retirement banner appeared at the top of the portal.

None of this is anyone's fault. HorizonCloud never wrote down a rule, so each engineer picked the first thing that worked in the portal. Your job in this chapter is to turn each finding into a service choice, a configuration standard and a date.

Rasika Patwardhan, the cloud platform lead, owns the landing zone, so she will own most of the standards. Jeevan Pawaskar, the FinOps analyst, wants to know which of these things cost money before anyone turns them on.

Here is the plan you give Kaustubh, with real product dates on the right and HorizonCloud's own deadlines worked in.

```mermaid
timeline
  title Dates that shape HorizonCloud's security plan
  2025 : Azure AD B2C end of sale for new customers on 1 May
       : Entra Permissions Management retired on 1 November
  2026 : Key Vault API 2026-02-01 makes RBAC the default
       : Purview data governance retirement announced 12 November
       : Blueprints assignments frozen from 31 December
  2027 : Blueprints API off on 31 January
       : Key Vault control-plane APIs before 2026-02-01 retire 27 February
       : Purview Unified Catalog and Data Map end of support 12 November
  2030 : Azure AD B2C supported until at least May
```

> **Aha!** Notice how many of the dates are retirements rather than launches. Half of a principal architect's security work in 2026 is keeping up with what is going away. Put every retirement date into a shared calendar with an owner, not into someone's memory.

---

### Microsoft Entra ID

#### What it is and the problem it solves

**In plain English:** Entra ID is the company's list of people and the machine that checks them at the door. It signs staff in, decides what extra proof to ask for, and hands out short-lived passes that every app, and Azure itself, will trust.

**Microsoft Entra ID** (formerly Azure Active Directory) is Microsoft's cloud identity provider and directory. It holds your staff, groups, devices, apps and service principals. It signs people in, applies your sign-in rules and issues the tokens that every Microsoft cloud service and your own apps trust.

**The everyday analogy:** think of it as the reception desk and badge office of an office building:

- The **tenant** is the building. Every Azure subscription trusts exactly one tenant, and that is where the role assignments for your resources are checked.
- **Users and groups** are the staff register.
- **Conditional Access** is the guard at the door. It checks more than the badge: who you are, which device you're on, where you are, how risky the sign-in looks, and what you are trying to reach.
- **Tokens** are the visitor passes that every room (every app and API) checks before letting you in.
- **Privileged Identity Management (PIM)** is the key cabinet. You sign the master key out for an hour, with a reason, and it comes back automatically.

Where the analogy breaks: a building badge works until someone takes it back. Entra's passes, the tokens, expire on their own, and with CAE a disabled account loses access within minutes. So revoking access is a question of token lifetimes and events, not of collecting a badge at the door.

The problem Entra ID solves is that without it, each app keeps its own password list. Leavers then keep access somewhere, MFA is patchy, and nobody can answer "who can reach production?" in one place.

#### When to use it and when not

Use Entra ID for:

- **every member of staff and every admin**, in one workforce tenant;
- **internal apps and APIs** that staff use, through app registrations;
- **partners and contractors** who already have their own Entra ID or Microsoft account, through **B2B collaboration** as guests in your workforce tenant;
- **Azure RBAC**, because Azure resources only trust the tenant that the subscription belongs to.

Don't use it for:

- **Consumer customers.** Shoppers and learners who sign up themselves belong in a separate **external tenant** with Entra External ID (next section). Putting thousands of customers into the workforce tenant mixes them into staff people pickers and admin views, and makes every Conditional Access policy harder to reason about.
- **Fine-grained business authorisation.** App roles and groups answer coarse questions such as "is this person a course author?". They cannot answer "may this author edit *this* course?". That check belongs in your application.
- **Legacy LDAP or Kerberos apps**, unless you add Microsoft Entra Domain Services (managed AD DS) or keep a domain controller. Entra ID itself speaks OpenID Connect, OAuth 2.0 and SAML, not LDAP.

**Compared with its siblings:** Active Directory Domain Services on premises is the old building, and Entra Connect or Cloud Sync is the corridor between them. Entra External ID is the separate customer entrance. Entra ID Governance adds access reviews and lifecycle workflows on top; check current licensing for what it includes.

> **Boundary check:** Entra ID proves who someone is and issues tokens. It doesn't decide what they may do inside your app. Conditional Access runs at sign-in and token refresh, not on every API call, so a stolen token stays valid until it expires, unless a CAE-capable resource sees a critical event first.

**Edge cases and exceptions:**

- **New policies forget the break-glass accounts.** A policy created from a template for "all users" includes them unless you exclude them. Put both accounts in one exclusion group that every policy references, and alert when a policy doesn't exclude it.
- **Report-only isn't always invisible.** A report-only policy that checks device compliance can still prompt users on some platforms to pick a device certificate. Warn the pilot group before you start.
- **"All users" doesn't cover workloads.** Service principals and managed identities aren't users, so user policies never apply to them. Conditional Access for workload identities is a separate feature with its own licensing.
- **PIM activation isn't instant everywhere.** A newly activated role can take a few minutes to take effect. Put that delay in the incident runbook, so nobody activates twice and assumes PIM is broken.

#### Production configuration checklist

| Area | Dev/test | Production standard |
|---|---|---|
| Licence | Free is enough for a sandbox tenant | **P1** for Conditional Access for everyone. **P2** (or a suite that includes it) for ID Protection risk policies and PIM. Check the current licensing guide, because bundles change. |
| Tenants | A separate dev tenant only if you test tenant-wide settings | One workforce tenant. Customers go in an external tenant. |
| Break-glass | Not needed | **Two cloud-only emergency access accounts**, excluded from Conditional Access, protected by FIDO2 keys kept in separate safes, with an alert on every sign-in |
| MFA | Required | **Phishing-resistant** methods (passkeys or FIDO2, Windows Hello for Business, certificate-based authentication) required for admins through authentication strengths. Retire SMS for staff. |
| Conditional Access | Report-only first | Baseline: require MFA for all users; block legacy authentication; phishing-resistant MFA for admin roles and the Azure management endpoints; compliant or hybrid-joined device for admin portals; sign-in and user risk policies (P2) |
| Privileged access | — | **No standing Owner, User Access Administrator or Global Administrator.** PIM eligible assignments with approval, justification and a maximum activation of a few hours |
| App consent | — | User consent off, or limited to verified publishers and low-risk permissions. Turn on the **admin consent workflow**. |
| App credentials | Secrets tolerated briefly | **No client secrets.** Use managed identities, federated credentials or certificates. Every app registration has at least two named owners. |
| Session | Defaults | **Continuous Access Evaluation** on for capable clients. CAE tokens can live up to **28 hours**. Critical events (user disabled, password reset, high user risk) reach resource providers in up to **15 minutes**, and IP-based enforcement is instant. |
| Logging | Portal only | Sign-in, audit, provisioning and risk logs streamed to **Log Analytics** through diagnostic settings, with retention set to match your audit needs |
| HA | — | Entra ID is a global service, so you don't configure zones. Your resilience work is break-glass accounts, report-only testing of every policy, and not putting every admin behind one device policy. |
| Cost traps | — | P2 licences for people who don't need them. B2B guest usage beyond the free monthly active user allowance (check the current pricing). Log Analytics ingestion of high-volume sign-in logs without a plan. |

> **Watch out!** Entra Permissions Management, the multicloud CIEM product, **retired on 1 November 2025** (end of sale was in April and May 2025). If an old design document or interview answer still recommends it, correct it. CIEM capabilities now sit in **Defender for Cloud**, covered later in this chapter.

#### Reference architecture

HorizonCloud's workforce identity after the fix: staff and admins sign in through Conditional Access, admins activate roles through PIM, and every log lands in one workspace.

```mermaid
flowchart LR
  staff["Staff<br/>passkeys"]
  admins["Platform admins<br/>FIDO2 keys"]
  partner["Partner engineers<br/>B2B guests"]
  subgraph tenant["Workforce tenant"]
    entra["Microsoft Entra ID"]
    ca["Conditional Access<br/>MFA, device, risk"]
    pim["PIM<br/>eligible roles"]
  end
  arm["Azure Resource Manager<br/>role assignments"]
  apps["Internal apps<br/>admin console, CMS"]
  la["Log Analytics<br/>sign-in and audit logs"]
  staff --> ca
  admins --> ca
  partner --> ca
  ca --> entra
  entra --> apps
  entra --> pim
  pim --> arm
  entra --> la
```

The sign-in itself is where Conditional Access and CAE do their work. This is the sequence for an admin opening the Azure portal.

```mermaid
sequenceDiagram
  participant U as Admin browser
  participant E as Entra ID
  participant C as Conditional Access
  participant P as PIM
  participant A as Azure Resource Manager
  U->>E: Sign in to Azure portal
  E->>C: Evaluate policies for user, device, location, app
  C-->>E: Require phishing-resistant MFA and compliant device
  E->>U: Prompt for passkey
  U->>E: Passkey assertion
  E-->>U: Token with no standing Owner role
  U->>P: Activate Owner on rg-horizon-shop-prod-uks for 2 hours with reason
  P-->>U: Approved by second admin
  U->>A: Change request with new token
  A-->>U: Allowed until activation expires
  Note over E,A: If the admin is disabled, CAE revokes the session within minutes
```

#### Worked example: answering the first question with evidence

The questionnaire's first question asks: "Do your staff sign in with phishing-resistant MFA, and is privileged access time-bound?" In month 6 the honest answer is no. Here's how Sanika turns it into a yes with evidence, in two weeks. The counts are illustrative.

| Item | Month 6 finding | After the fix | Evidence for the insurer |
|---|---|---|---|
| Staff MFA | Push and SMS | Passkeys for everyone; an authentication strength that requires phishing-resistant MFA for admin roles | Conditional Access policy export |
| Standing Owner | 4 people, permanent | 0 standing; 4 eligible through PIM, second-person approval, 2-hour maximum | PIM activation report |
| Break-glass | None | 2 cloud-only accounts with FIDO2 keys, an alert on every sign-in | Alert rule and a test sign-in record |
| Legacy authentication | Unknown | Blocked | Sign-in log query showing zero legacy sign-ins |

The rollout matters as much as the settings. Every policy ran in report-only for 7 days first. The "would have blocked" list held three people who had only SMS registered, and one forgotten mailbox using basic SMTP authentication for a printer. All four were fixed before enforcement, so the switch-on day produced no helpdesk tickets.

#### Configure it

Most tenant settings are Microsoft Graph objects rather than Azure resources. The `az` CLI covers app registrations, and `az rest` reaches the rest of Graph.

```bash
# A single-tenant app registration for the internal admin console
az ad app create \
  --display-name "horizon-admin-console-prod" \
  --sign-in-audience AzureADMyOrg \
  --web-redirect-uris "https://admin.horizoncloud.example/signin-oidc"

APP_ID=$(az ad app list --display-name "horizon-admin-console-prod" --query "[0].appId" -o tsv)
az ad sp create --id "$APP_ID"

# Require assignment, so only assigned groups can sign in to the console
SP_ID=$(az ad sp show --id "$APP_ID" --query id -o tsv)
az ad sp update --id "$SP_ID" --set appRoleAssignmentRequired=true

# A Conditional Access policy in report-only mode (shape only; check the current Graph schema)
az rest --method post \
  --url "https://graph.microsoft.com/v1.0/identity/conditionalAccess/policies" \
  --body '{
    "displayName": "CA010 Admins require phishing-resistant MFA",
    "state": "enabledForReportingButNotEnforced",
    "conditions": {
      "users": { "includeRoles": ["62e90394-69f5-4237-9190-012177145e10"],
                 "excludeUsers": ["<break-glass-1-object-id>", "<break-glass-2-object-id>"] },
      "applications": { "includeApplications": ["All"] }
    },
    "grantControls": { "operator": "AND",
      "authenticationStrength": { "id": "00000000-0000-0000-0000-000000000004" } }
  }'
```

The role ID above is the built-in Global Administrator template, and the authentication strength ID is the built-in phishing-resistant MFA strength. Both are well known, but confirm them in your tenant before you rely on them.

For infrastructure as code, the **Microsoft Graph Bicep extension** lets you declare app registrations next to the Azure resources that use them. This is shape only; check the current extension version and resource API.

```bicep
extension microsoftGraphV1

resource adminApp 'Microsoft.Graph/applications@v1.0' = {
  uniqueName: 'horizon-admin-console-prod'
  displayName: 'horizon-admin-console-prod'
  signInAudience: 'AzureADMyOrg'
  web: {
    redirectUris: [ 'https://admin.horizoncloud.example/signin-oidc' ]
  }
}

resource adminSp 'Microsoft.Graph/servicePrincipals@v1.0' = {
  appId: adminApp.appId
  appRoleAssignmentRequired: true
}
```

Stream the tenant logs to Log Analytics. Tenant diagnostic settings live under the `microsoft.aadiam` provider. This is shape only, so check the current API version and category names.

```bash
az rest --method put \
  --url "https://management.azure.com/providers/microsoft.aadiam/diagnosticSettings/to-log-horizon-sec?api-version=2017-04-01" \
  --body '{
    "properties": {
      "workspaceId": "/subscriptions/<sub>/resourceGroups/rg-horizon-sec-prod-uks/providers/Microsoft.OperationalInsights/workspaces/log-horizon-sec-prod-uks",
      "logs": [
        { "category": "SignInLogs", "enabled": true },
        { "category": "AuditLogs", "enabled": true },
        { "category": "NonInteractiveUserSignInLogs", "enabled": true },
        { "category": "ServicePrincipalSignInLogs", "enabled": true },
        { "category": "ManagedIdentitySignInLogs", "enabled": true },
        { "category": "RiskyUsers", "enabled": true }
      ]
    }
  }'
```

> **Try this yourself:** In a test tenant, create one Conditional Access policy in **report-only** mode that requires MFA for all users. Sign in a few times, then open the sign-in log and read the "Report-only" tab for each sign-in. You'll see exactly who the policy *would* have blocked before it blocks anyone.

#### Field notes

> **War story:** In month 3, Horizon Shop's nightly order export to the warehouse partner stopped on a Saturday. The app registration that called the partner's API used a client secret, which Mangesh had created with a 12-month expiry in the first week. Nobody owned the app registration, and nobody got a warning. The fix took ten minutes, but finding the cause took four hours. HorizonCloud now has a rule that new app registrations get no secrets at all. The two that still need a certificate have two named owners and an expiry alert at 30 days.

Two more failures you will see:

- **The policy that locked everyone out.** Someone creates "Require compliant device: all users, all apps", switches it straight to *On*, and forgets that admins sign in from unmanaged laptops during an incident. Always use report-only first, and always exclude the break-glass accounts.
- **The consent phish.** A user grants a malicious multi-tenant app `Mail.Read` because user consent was left open. Lock down consent before you need to.

> **Interview tip:** *"What's the difference between an app registration and an enterprise application?"* One line: the app registration is the global definition of the app in its home tenant, and the enterprise application (the service principal) is that app's local instance in each tenant where it is used, which holds assignments, consent and sign-in policy.

> **Mini-challenge:** At 02:10, during an incident, the platform on-call engineer's laptop dies. She borrows a colleague's personal laptop to reach the Azure portal. The admin Conditional Access policy requires a compliant device. What happens, and what's the right way out?
>
> <details><summary>Answer</summary>
>
> She's blocked, which is the policy working. Don't switch the policy off at 02:10. The right answers are prepared in advance: a spare managed device for on-call, or a privileged access workstation, plus her own FIDO2 key. The break-glass accounts are for a tenant-wide lockout, when no admin can sign in at all, not for one person's broken laptop. Using one for this would set off its alert and start a review. Afterwards, add "spare on-call device" to the incident runbook.
>
> </details>

> 🔗 **Deep dive:** Tenants, consent, app roles and Conditional Access are covered in depth in [Entra ID, External ID and authorisation](#sec-entra-authz), especially [Conditional Access: the sign-in policy engine](#sec-entra-authz/h-conditional-access-the-sign-in-policy-engine) and [Continuous Access Evaluation](#sec-entra-authz/h-continuous-access-evaluation). Token internals are in [Tokens under the hood](#sec-tokens), and PIM in a Zero Trust design is in [Just-in-time access and PIM](#sec-zero-trust/h-just-in-time-access-and-pim).

---

### Microsoft Entra External ID

#### What it is and the problem it solves

**In plain English:** External ID is a ready-made front door for your customers. Sign-up, sign-in, password reset, MFA and account deletion are run by Microsoft. Your app receives a token that says who the customer is, and never sees a password.

**Microsoft Entra External ID** is Microsoft's customer identity and access management (CIAM) service. It lets people outside your organisation sign up and sign in to your apps: consumers, learners, small business customers.

It comes in two configurations:

- An **external tenant** is a separate tenant built for customers. It has self-service sign-up, branded sign-in pages, social and email one-time passcode sign-in, attribute collection and user flows. HorizonCloud's shoppers and learners go here. The external tenant configuration is generally available.
- **B2B collaboration in a workforce tenant** invites partner staff into your normal tenant as guests. This is how HorizonCloud's video encoding agency gets access to the content management system.

**The everyday analogy:** a department store. The staff entrance at the back (the workforce tenant) has badges, keycards and a security desk. The customer entrance at the front (the external tenant) is designed for thousands of strangers to walk in, register for a loyalty card in a minute, and walk out again. You would not run both through the same door.

Where the analogy breaks: a store's two entrances lead into the same building. The two tenants are separate buildings. A staff account doesn't exist in the customer tenant, and nothing in one tenant's Conditional Access applies in the other.

The problem it solves is the one Mangesh solved by hand: password storage, password reset, lockout, MFA, social sign-in, account deletion and breach response. These are hard to build and dangerous to own. External ID makes them Microsoft's problem and hands your app standard OpenID Connect tokens.

**What happened to Azure AD B2C?** Azure AD B2C was the previous customer identity service. Here is its status:

- **End of sale for new customers was 1 May 2025.** A company that wasn't already a B2C customer can no longer create a B2C tenant, which is exactly what Mangesh ran into.
- **Existing B2C tenants are supported until at least May 2030**, but they get no new features.
- The successor is **Entra External ID** with an external tenant.
- A Microsoft Q&A answer says the B2C P2 / ID Protection add-on was discontinued on 15 March 2026. This is not confirmed on an official page, so check the current B2C FAQ if it matters to you.

So in 2026, a greenfield project has only one Microsoft choice for CIAM: External ID. An existing B2C customer has years of runway, and should plan a migration when External ID covers the features they use.

#### When to use it and when not

Use External ID when:

- members of the public or business customers **sign themselves up** to your app;
- you want **social sign-in**, email one-time passcodes or local accounts without storing passwords yourself;
- you need **branding** per app and, optionally, a custom domain on the sign-in page;
- you want to **call your own API during sign-up or token issuance**, for example to check a learner's licence or add a claim. External ID calls these hooks *custom authentication extensions*. Check the current docs for which events are supported.

Don't use it when:

- the people are **staff**: use the workforce tenant;
- the people are **partner staff with their own Entra tenant**: B2B collaboration in your workforce tenant is simpler, and their own company controls their MFA and offboarding;
- you are an **existing B2C customer with heavy Identity Experience Framework custom policies**. Stay on B2C until External ID covers what those policies do. Check Microsoft's current feature comparison and migration guidance, and plan the move well before 2030;
- you need one identity platform across several clouds with features External ID doesn't offer. Third-party CIAM products exist, and the decision then is about features and contracts, not Azure.

**Compared with its siblings:** the workforce tenant is for people you employ or contract. The external tenant is for people you sell to. B2B is for people you work with who already have an identity somewhere else.

> **Boundary check:** External ID removes password storage, not identity work. You still own what you collect, the promise to delete it, fraud at sign-up, and the API a custom extension calls. It doesn't migrate users for you either: moving 40,000 shoppers is your project, with your cut-over plan.

**Edge cases and exceptions:**

- **Customers change their email address.** Email is a sign-in identifier, not an identity. Key every customer record on the token's immutable object ID, never on email.
- **A different issuer.** External tenants issue tokens from their own `ciamlogin.com` authority. An API that only trusts the workforce tenant's issuer rejects them. Read the issuer from the tenant's OpenID configuration document and configure API Management to match.
- **One person, two accounts.** A shopper who signs up with email today and a social account next month gets two identities. Decide your linking rule before launch; check the current docs for account linking support.
- **Social providers that send no verified email.** Don't treat an email claim as proof of ownership unless the provider or an email one-time passcode verified it.

#### Production configuration checklist

| Area | Dev/test | Production standard |
|---|---|---|
| Tenants | One external tenant for dev and test | A **separate external tenant for production**. Test users and test apps never live in it. |
| Data location | Any | Choose the tenant's geography at creation for UK and EU customers. Check what the current docs say about where customer data is stored, because you can't move a tenant later. |
| Sign-in methods | Email and password | Email with password or email one-time passcode, plus the social providers your customers actually use. Check the current list of supported identity providers. |
| MFA | Off | On for any account that can buy something or see personal data. Check which second factors are available and which are billed as add-ons, such as SMS. |
| Sign-up attributes | Anything | **Collect the minimum.** Name and email for learners. Anything else needs a purpose under UK GDPR. |
| Custom domain | No | A branded sign-in domain, for example `login.horizoncloud.example`, usually fronted by **Azure Front Door**. Check the current custom URL domain guidance. |
| Apps | One test app | One app registration per client app, with exact redirect URIs. Use the authorisation code flow with PKCE, and never the implicit flow. |
| Extensions | — | Custom authentication extensions call an API protected by Entra auth. They need a timeout budget and a fail-safe behaviour. |
| Account lifecycle | — | A **self-service delete** path and an admin delete path, both logged, to meet right-to-erasure requests |
| Logs | Portal | Sign-in and audit logs to Log Analytics, kept as long as your fraud investigations need |
| Bot and fraud defence | — | Rate limits and fraud protection on sign-up. Check the current docs for the integrations External ID supports. |
| Cost traps | — | Billing is based on **monthly active users** above a free allowance, plus add-ons such as SMS. Check current pricing. A sign-up bot creating thousands of accounts costs money as well as cleanup time. |

> **Watch out!** Because the external tenant is a real Entra tenant, it is tempting to give engineers standing Global Administrator there "because it's only customers". It is the opposite: the external tenant holds the personal data of every customer you have. Apply PIM and phishing-resistant MFA to its admins exactly as you do in the workforce tenant.

#### Reference architecture

Shoppers and learners reach the branded sign-in page through Front Door. The external tenant issues tokens. The apps call their APIs through API Management, which validates the issuer.

```mermaid
flowchart LR
  cust["Shoppers and learners"]
  afd["Azure Front Door<br/>login.horizoncloud.example"]
  subgraph exttenant["External tenant"]
    extid["Entra External ID<br/>user flows, branding"]
    hook["Custom auth extension<br/>licence check"]
  end
  shop["Horizon Shop web app"]
  learn["Horizon Learn web app"]
  apim["API Management<br/>validate issuer and audience"]
  api["Learner API<br/>Azure Container Apps"]
  la["Log Analytics"]
  cust --> afd
  afd --> extid
  extid --> hook
  hook --> api
  extid --> shop
  extid --> learn
  shop --> apim
  learn --> apim
  apim --> api
  extid --> la
```

Moving Mangesh's 40,000 shoppers off the home-grown table is a migration of its own. The diagram shows the path HorizonCloud chose. Whether External ID can verify old password hashes on first sign-in ("just-in-time" password migration) depends on what your tenant supports today, so check the current docs. HorizonCloud planned for the simpler path: bulk-create users without passwords and ask each shopper to set a new one through a one-time passcode.

```mermaid
flowchart TD
  a["Home-grown password table<br/>in Azure SQL Database"]
  b["Export users<br/>email, name, id"]
  c["Bulk create users in external tenant<br/>through Microsoft Graph"]
  d{"First sign-in<br/>after cut-over"}
  e["Email one-time passcode<br/>then set new password"]
  f["Map old user id<br/>to new object id"]
  g["Delete password hashes<br/>after 90 days"]
  a --> b
  b --> c
  c --> d
  d --> e
  e --> f
  f --> g
```

#### Worked example: one learner, from sign-up to erasure

An employee of the insurer starts her compliance course. Here's every step her identity takes. The timings are illustrative.

| Step | What happens | Who owns it |
|---|---|---|
| 1. Visit | She opens `learn.horizoncloud.example` and is redirected to `login.horizoncloud.example` through Front Door | HorizonCloud: domain and Front Door |
| 2. Sign up | Email one-time passcode, then name and email. Nothing else is collected | External ID user flow |
| 3. Licence check | A custom authentication extension calls the Learner API, which confirms she's one of the insurer's 8,000 seats and adds a `licence` claim. Budget: 2 seconds | HorizonCloud: the API and its timeout |
| 4. Token | The Learn app receives a token and stores her progress under its object ID | Learn app |
| 5. Nine months later | She uses the delete option in her Learn profile. The Learn API deletes her progress records by object ID, then deletes her account in the external tenant through Microsoft Graph, and logs both steps | HorizonCloud: the data, the account deletion call and the log |

Step 5 is the one questionnaires ask about. Deleting the identity is a button. Deleting everything keyed to it is a process you design, test and log.

#### Configure it

You create an external tenant in the Entra admin centre or the Azure portal. It is also exposed as an Azure resource, `Microsoft.AzureActiveDirectory/ciamDirectories`, but that resource type and its API version have been in preview, so treat this as shape only and check the current API version.

```bicep
resource extTenant 'Microsoft.AzureActiveDirectory/ciamDirectories@2023-05-17-preview' = {
  name: 'horizoncustomers.onmicrosoft.com'
  location: 'Europe'
  sku: {
    name: 'Standard'
    tier: 'A0'
  }
  properties: {
    createTenantProperties: {
      displayName: 'Horizon Customers'
      countryCode: 'GB'
    }
  }
}
```

After that, everything happens inside the external tenant through Microsoft Graph:

```bash
# Sign in to the external tenant (it has no subscription of its own)
az login --tenant horizoncustomers.onmicrosoft.com --allow-no-subscriptions

# App registration for Horizon Learn's web front end
az ad app create \
  --display-name "horizon-learn-web-prod" \
  --sign-in-audience AzureADMyOrg \
  --web-redirect-uris "https://learn.horizoncloud.example/signin-oidc"

# A sign-up and sign-in user flow (shape only; check the current Graph schema)
az rest --method post \
  --url "https://graph.microsoft.com/v1.0/identity/authenticationEventsFlows" \
  --body '{
    "@odata.type": "#microsoft.graph.externalUsersSelfServiceSignUpEventsFlow",
    "displayName": "Learners sign up and sign in",
    "onInteractiveAuthFlowStart": {
      "@odata.type": "#microsoft.graph.onInteractiveAuthFlowStartExternalUsersSelfServiceSignUp",
      "isSignUpAllowed": true
    },
    "onAuthenticationMethodLoadStart": {
      "@odata.type": "#microsoft.graph.onAuthenticationMethodLoadStartExternalUsersSelfServiceSignUp",
      "identityProviders": [ { "id": "EmailPassword-OAUTH" } ]
    }
  }'
```

> **Mini-challenge:** HorizonCloud's encoding agency has 12 engineers who need the content management system. Someone proposes creating them as local accounts in the external tenant "so they're kept away from staff". What's wrong with that, and what should you do instead?
>
> <details><summary>Answer</summary>
>
> The agency engineers are not customers. Local accounts in the external tenant would make HorizonCloud responsible for their passwords, MFA and offboarding, and the agency could not disable a leaver's access itself. Invite them as **B2B guests in the workforce tenant**. Their own organisation authenticates them, and you apply Conditional Access, an access package with an expiry, and an access review every quarter.
>
> </details>

#### Field notes

> **War story:** The first version of the Horizon Learn sign-up form asked for date of birth, job title, employer and phone number "because marketing might want them". The insurer's data protection officer spotted it in the pilot review and asked for the lawful basis for each field. There wasn't one. HorizonCloud cut the form to name and email, and moved job title into the learner's profile as an optional field with a stated purpose. Every attribute you collect at sign-up is an attribute you must protect, export on request and delete.

The common technical failures are a redirect URI mismatch after a domain change, and a custom authentication extension that times out under load and blocks every sign-in. Give extensions their own scaling and a tested failure mode.

> **Interview tip:** *"A new consumer app in 2026 needs sign-up and sign-in on Microsoft's identity platform. Azure AD B2C or Entra External ID?"* One line: Entra External ID in an external tenant, because B2C has been closed to new customers since 1 May 2025 and only gets support, not new features, until at least May 2030.

> 🔗 **Deep dive:** The workforce-versus-customer split is explained in [Workforce vs customers: Entra ID and Entra External ID](#sec-entra-authz/h-workforce-vs-customers-entra-id-and-entra-external-id), with a one-page comparison in the [Entra ID vs External ID quick table](#sec-cheatsheet/h-entra-id-vs-external-id-quick-table). A full B2C migration plan is worked through in [Q44 of the Security Tier 3 interview bank](#sec-interview-tier3/h-q44-vaultpay-s-consumer-facing-sign-in-runs-on-azure-ad-b2c-plan-the-migration-to-entra-external-id).

---
### Managed identities and workload identity federation

#### What it is and the problem it solves

**In plain English:** a managed identity is a login that Azure gives to a piece of your infrastructure. Azure holds the credential and rotates it, and your code just asks for a token. Federation does the same for things outside Azure, by trusting their own short-lived ID cards.

A **managed identity** is an identity in Entra ID that belongs to an Azure resource rather than a person. Azure creates the credential, keeps it inside the platform, rotates it, and hands your code a token when it asks. Your code never sees a password, key or certificate.

**The everyday analogy:** a company car with a built-in toll tag. The driver never carries cash or a card for the tolls. The tag is bolted to the car, the toll company bills the fleet account, and if the car is scrapped the tag dies with it. A connection string in an app setting is the opposite: cash in the glovebox, which anyone who opens the door can take.

Where the analogy breaks: a toll tag only pays tolls. A managed identity opens whatever its roles allow, so anything that can run code on that resource, a compromised package or a debug console, drives with the same tag.

There are two kinds:

- **System-assigned.** It is created with the resource and deleted with it, and it can't be shared. It's one identity, one resource, one lifecycle. It suits a single app that owns its own access.
- **User-assigned.** It is a standalone Azure resource (`Microsoft.ManagedIdentity/userAssignedIdentities`) that you create first and attach to one or more resources. It survives when those resources are deleted and recreated, and you can grant its roles **before** the app exists. That solves the chicken-and-egg problem in infrastructure as code, for example a Storage account that needs a customer-managed key from Key Vault at creation time.

How the app gets a token depends on where it runs. On a VM it calls the Instance Metadata Service at `169.254.169.254`. The request must carry the `Metadata: true` header and must not carry `X-Forwarded-For`, which is an anti-SSRF control. App Service, Functions and Container Apps expose a local identity endpoint instead. Either way, the Azure Identity SDK hides the difference.

**Workload identity federation** covers workloads that are *not* Azure resources: a GitHub Actions job, a Kubernetes pod, a Terraform Cloud run, a workload in another cloud. Instead of a secret, you add a **federated identity credential (FIC)** to an app registration or a user-assigned managed identity. The FIC says: "trust a token from this issuer, with this subject and this audience." The external workload presents its own short-lived token, and Entra exchanges it for an Entra access token. Nothing long-lived is stored anywhere.

Some current facts worth knowing:

- FICs work on **app registrations and user-assigned managed identities**, not on system-assigned ones.
- **A managed identity used as a federated credential** on an app registration has been **GA since 8 May 2025**. This lets a workload in one tenant reach resources in another tenant without any secret.
- *Flexible* FICs, which allow wildcard-style claim matching for GitHub, GitLab and Terraform Cloud, have a conflicting status: an Entra blog listed them as GA, but the Learn page still says preview. Check the current docs before you depend on them.
- **AKS Workload ID** has been GA since April 2023 and is the replacement for the deprecated pod-managed identity.

#### When to use it and when not

Use a managed identity when:

- **any Azure-hosted compute** (App Service, Functions, Container Apps, AKS, VMs, Logic Apps, Data Factory) calls a service that accepts Entra tokens: Storage, Key Vault, Azure SQL Database, Cosmos DB, Service Bus, Event Hubs, Foundry and Azure OpenAI, AI Search, App Configuration, or your own APIs;
- **Azure Policy** needs to remediate resources with `deployIfNotExists` or `modify` (covered later in this chapter);
- a **resource needs to reach another resource at creation**, such as a Storage account using a customer-managed key. Use a user-assigned identity.

Use workload identity federation when:

- **CI/CD pipelines** deploy to Azure (GitHub Actions, Azure Pipelines service connections, GitLab);
- **Kubernetes pods** need Azure access (AKS Workload ID);
- a workload runs **in another cloud or another tenant**.

Don't rely on them when:

- the target is a **third-party API that only accepts its own API key**, such as the payment provider or the email service. The key still has to exist. The managed identity reads it from Key Vault, which is the next section.
- the workload runs **on premises without an OIDC issuer**. Azure Arc-enabled servers get a managed identity, which is often the cleanest answer. Otherwise use a service principal with a certificate, never a secret.

**System- or user-assigned?** The table is the short version:

| Question | System-assigned | User-assigned |
|---|---|---|
| Lifecycle | Dies with the resource | Independent |
| Share across resources | No | Yes, within one trust boundary |
| Grant roles before the app exists | No | Yes |
| Survives delete-and-recreate | No, you get a new principal and orphaned role assignments | Yes |
| Federated credentials | No | Yes |
| Best for | One-off resources, Policy assignments, quick wins | Production fleets defined in IaC, CMK, AKS Workload ID, pipelines |

HorizonCloud's rule: **one user-assigned identity per app per environment**, created by the platform pipeline before the app, with its role assignments in the same template. Sharing one identity across Horizon Shop and Horizon Learn would mean a bug in one could read the other's data, so identities are never shared across products.

> **Boundary check:** a managed identity removes the stored credential, not the blast radius. Code running on the resource can use every role the identity holds. It only works with services that accept Entra tokens, and only for code running on that resource. A developer's laptop needs its own identity.

**Edge cases and exceptions:**

- **Control plane is not data plane.** Contributor on a Storage account lets you change its settings, not read its blobs with Entra auth. Reading needs Storage Blob Data Reader. The same split applies to Key Vault, Service Bus and Cosmos DB.
- **Several identities on one resource.** With more than one user-assigned identity attached, `DefaultAzureCredential` doesn't know which to use. Set the client ID explicitly, for example through `AZURE_CLIENT_ID`.
- **New role assignments take a few minutes.** An app started straight after its role assignment can fail its first calls. Create identities and roles before the app, as the user-assigned pattern does, and retry on startup.
- **It works on my laptop.** Locally, `DefaultAzureCredential` falls back to the developer's own sign-in, often with wider rights than the app. Give developers the app's narrow roles in dev, and smoke-test the real identity in staging.

#### Production configuration checklist

| Area | Standard |
|---|---|
| Kind | User-assigned for anything defined in IaC. System-assigned is acceptable for Policy assignments and isolated one-off resources. |
| Granularity | One identity per app per environment. Never share across products or environments. |
| Roles | **Data-plane roles at the narrowest scope**: Storage Blob Data Reader on one container rather than Contributor on the account, Key Vault Secrets User on one vault, Service Bus Data Sender on one queue |
| Local auth | **Turn off keys** wherever the service allows it: Storage shared key access, Service Bus and Event Hubs SAS (`disableLocalAuth`), Cosmos DB keys, Entra-only authentication on Azure SQL. Otherwise the managed identity is only an extra door, and the key remains. |
| Federation | Subjects match exactly, for example `repo:horizoncloud/shop-api:environment:production`. Bind production deployments to a GitHub **environment** with required reviewers, not to "any branch". |
| Token caching | The platform and the SDK cache tokens. A role you remove may keep working until the cached token expires, which can be hours. Plan revocation with that in mind, and check the current docs for the cache behaviour on your host. |
| Monitoring | `ManagedIdentitySignInLogs` streamed to Log Analytics, with an alert on sign-ins from unexpected resources |
| Policy | Audit or deny resources that keep local auth on, and app registrations that have client secrets |
| HA | Nothing to configure. Managed identities follow the resource. |
| Cost traps | Managed identities are free. The real cost is orphaned role assignments and over-broad roles that nobody reviews. |

> **Aha!** A managed identity on a Storage account that still has shared key access turned on is like fitting a fingerprint lock to a door that also has a key under the mat. The audit question is never "do we use managed identity?" but "**is there any other way in?**"

#### Reference architecture

Each app has its own user-assigned identity with narrow data-plane roles. The pipeline deploys through a federated credential, and, from year two, the Learn media pod on HorizonCloud's first AKS cluster uses Workload ID (there was no AKS in year one).

```mermaid
flowchart LR
  gh["GitHub Actions<br/>environment production"]
  subgraph ids["rg-horizon-identity-prod-uks"]
    uamiShop["id-horizon-shop-api-prod"]
    uamiDeploy["id-horizon-deploy-prod"]
    uamiLearn["id-horizon-learn-media-prod"]
  end
  aca["Azure Container Apps<br/>Shop API"]
  aks["Azure Kubernetes Service<br/>Learn media pod, year two"]
  kv["Key Vault"]
  sql["Azure SQL Database"]
  st["Storage Account"]
  sb["Service Bus"]
  arm["Azure Resource Manager"]
  gh -->|"OIDC token, federated"| uamiDeploy
  uamiDeploy --> arm
  aca --- uamiShop
  uamiShop -->|"Secrets User"| kv
  uamiShop -->|"db_datareader"| sql
  uamiShop -->|"Data Sender"| sb
  aks -->|"Workload ID"| uamiLearn
  uamiLearn -->|"Blob Data Contributor"| st
```

The federated exchange for the pipeline has no secret at any step:

```mermaid
sequenceDiagram
  participant G as GitHub Actions job
  participant O as GitHub OIDC issuer
  participant E as Entra ID
  participant A as Azure Resource Manager
  G->>O: Request ID token for audience api AzureADTokenExchange
  O-->>G: Signed token, subject repo horizoncloud shop-api environment production
  G->>E: Client assertion with GitHub token for id-horizon-deploy-prod
  E->>E: Match issuer, subject and audience to the federated credential
  E-->>G: Entra access token for Azure Resource Manager
  G->>A: Deploy Bicep with access token
  A-->>G: Deployment succeeded
```

#### Worked example: removing the Learn Function's storage key

Finding 3 said the video-processing Function reads a Storage account key from an app setting. Removing it safely takes five steps, in this order:

1. **Create the identity first.** A user-assigned identity for the Function, created by the platform template.
2. **Grant data-plane roles.** Storage Blob Data Contributor on the media container, and a queue data role for its trigger queue. The Functions host may need more for its own storage; check the current docs for identity-based host connections.
3. **Switch the connection.** Replace the key-based setting with an identity-based connection that names the account and the identity's client ID. This is shape only; check the setting names for your Functions version.
4. **Watch for stragglers.** For 48 hours, query `StorageBlobLogs` for requests whose `AuthenticationType` is the account key. HorizonCloud's query found one more: an old upload script on a contractor's laptop (illustrative).
5. **Rotate, then disable.** Rotate both account keys, so any leaked copy dies. Then set `--allow-shared-key-access false`, as in step 6 below.

The order is the lesson. Disable shared key first, and anything still using it breaks in production. Rotate last, and a leaked key keeps working the whole time.

#### Configure it

```bash
RG=rg-horizon-identity-prod-uks

# 1. A user-assigned identity for the Shop API
az identity create -g $RG -n id-horizon-shop-api-prod -l uksouth
PRINCIPAL_ID=$(az identity show -g $RG -n id-horizon-shop-api-prod --query principalId -o tsv)
IDENTITY_ID=$(az identity show -g $RG -n id-horizon-shop-api-prod --query id -o tsv)

# 2. Narrow data-plane role on one vault
KV_ID=$(az keyvault show -n kv-horizon-shop-prod-uks --query id -o tsv)
az role assignment create \
  --assignee-object-id "$PRINCIPAL_ID" --assignee-principal-type ServicePrincipal \
  --role "Key Vault Secrets User" --scope "$KV_ID"

# 3. Attach it to the Container App (one identity shared by the Shop API apps, catalogue-api and basket-api)
az containerapp identity assign -g rg-horizon-platform-prod-uks -n basket-api \
  --user-assigned "$IDENTITY_ID"

# 4. Federated credential so GitHub Actions can deploy without a secret
az identity create -g $RG -n id-horizon-deploy-prod -l uksouth
az identity federated-credential create -g $RG \
  --identity-name id-horizon-deploy-prod \
  --name gh-shop-api-production \
  --issuer "https://token.actions.githubusercontent.com" \
  --subject "repo:horizoncloud/shop-api:environment:production" \
  --audiences "api://AzureADTokenExchange"

# 5. AKS: turn on the OIDC issuer and Workload ID for the Learn cluster
az aks update -g rg-horizon-learn-prod-uks -n aks-horizon-learn-prod-uks \
  --enable-oidc-issuer --enable-workload-identity

# 6. Turn off shared key access on the media Storage account
az storage account update -g rg-horizon-learn-prod-uks -n sthorizonlearnproduks \
  --allow-shared-key-access false
```

The same identity, federated credential and role assignment in Bicep:

```bicep
param location string = resourceGroup().location
param vaultName string = 'kv-horizon-shop-prod-uks'

resource shopId 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: 'id-horizon-shop-api-prod'
  location: location
}

resource deployId 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: 'id-horizon-deploy-prod'
  location: location
}

resource ghFic 'Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials@2023-01-31' = {
  parent: deployId
  name: 'gh-shop-api-production'
  properties: {
    issuer: 'https://token.actions.githubusercontent.com'
    subject: 'repo:horizoncloud/shop-api:environment:production'
    audiences: [ 'api://AzureADTokenExchange' ]
  }
}

resource vault 'Microsoft.KeyVault/vaults@2026-02-01' existing = {
  name: vaultName
}

// Key Vault Secrets User
var secretsUserRoleId = '4633458b-17de-408a-b874-0445c86b69e6'

resource shopSecretsUser 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(vault.id, shopId.id, secretsUserRoleId)
  scope: vault
  properties: {
    principalId: shopId.properties.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', secretsUserRoleId)
  }
}
```

Two details in that template matter. `principalType: 'ServicePrincipal'` avoids a replication race when the identity was created seconds earlier. The `guid()` name makes the assignment idempotent across redeploys.

#### Field notes

> **War story:** In month 4, Mangesh deleted and recreated the Horizon Learn transcoding Function App to change its hosting plan. It used a system-assigned identity. The new app got a new principal, and the 14 role assignments that the old one held stayed behind on Storage, Service Bus and Key Vault, showing as "Identity not found". The new app had none of them, so it failed on its first queue message. Nobody was careless: the portal makes delete-and-recreate look harmless. The fix was a user-assigned identity owned by the platform template, so the app can be rebuilt any number of times without losing its access.

Another common failure is a federated credential whose subject says `ref:refs/heads/main` while the workflow runs in a GitHub environment, which changes the subject claim to `environment:production`. The error message shows the subject it received, so read it rather than guessing.

> **Interview tip:** *"Twelve Container Apps each need to read their own secrets. System-assigned or user-assigned identities?"* One line: user-assigned, one per app, created by IaC before the apps, so each app's role assignments exist before its first start and survive any redeploy.

> **Mini-challenge:** A developer reports that the Shop API reads its secrets fine on her laptop but fails in staging with a 403 from Key Vault. Locally she's signed in to the Azure CLI as herself, with Key Vault Secrets Officer on the dev vault. What's happening, and how do you stop this class of surprise?
>
> <details><summary>Answer</summary>
>
> On her laptop, `DefaultAzureCredential` uses her own developer sign-in, with its wide dev rights. In staging it uses the app's managed identity, which has no Key Vault Secrets User assignment on the staging vault, or isn't the identity the credential picked because the client ID wasn't set. The fix is to put the role assignment in the same template as the identity, set the client ID explicitly, and add a pipeline smoke test that reads one secret **as the app's identity** before traffic arrives.
>
> </details>

> 🔗 **Deep dive:** How the token is actually fetched, cached and validated is in [Managed identities and Key Vault](#sec-managed-identity), especially [System-assigned vs user-assigned](#sec-managed-identity/h-system-assigned-vs-user-assigned) and [Workload identity federation: trust a token from somewhere else](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else). The pipeline set-up is in [A federated identity for the pipeline](#sec-devsecops/h-1-a-federated-identity-for-the-pipeline-no-client-secret), and the AKS pod set-up is in [AKS: Workload ID for a pod](#sec-managed-identity/h-7-aks-workload-id-for-a-pod).

---

### Azure Key Vault and Managed HSM

#### What it is and the problem it solves

**In plain English:** Key Vault is a locked cabinet for the few secrets, keys and certificates you can't get rid of. Apps open it with their own identity, every opening is logged, and deleted items can be recovered.

**Azure Key Vault** is a managed store for the three kinds of sensitive object that must exist even after you've removed every secret you can:

- **Secrets:** opaque strings such as third-party API keys, webhook signing secrets, and passwords for systems that don't speak Entra.
- **Keys:** RSA and EC keys used for encryption, wrapping and signing. HSM-protected keys never leave the hardware in plaintext. Your code sends data to the vault, and the vault performs the operation.
- **Certificates:** X.509 certificates with lifecycle management and auto-renewal from integrated certificate authorities.

**The everyday analogy:** a bank's safe-deposit room. Your app, identified by its managed identity, can open only its own box. Every opening is logged. If someone empties a box by mistake, the bank keeps the contents in a holding area for weeks (soft delete). If you've asked for it, the bank refuses to destroy anything early even when the account owner insists (purge protection).

Where the analogy breaks: a bank hands you what's in your box. For HSM-protected keys, Key Vault never does. Your app passes data in and gets the result back, and the key never leaves.

There are four related products, and choosing between them is the first decision:

| Product | What you get | Use it for |
|---|---|---|
| **Key Vault Standard** | Multi-tenant vault. Software-protected keys, plus secrets and certificates. | Most application secrets and certificates |
| **Key Vault Premium** | The same vault, plus **HSM-protected keys**. The HSMs are at **FIPS 140-3 Level 3**. | Customer-managed keys for Storage, SQL TDE and Cosmos DB when policy says keys must be HSM-backed |
| **Managed HSM** | A **single-tenant**, dedicated HSM pool at **FIPS 140-3 Level 3** (firmware moved from 140-2 in 2025). It has its own local RBAC and a **security domain** that you hold. | Regulated workloads where a customer or regulator wants keys in hardware no other tenant shares, and where you control the key material's recovery |
| **Azure Cloud HSM** | A separate product, **GA since March 2025** | Applications that need direct HSM access rather than a Key Vault-style API. Check the current docs for the interfaces it supports. |

#### What changed in 2026: RBAC by default, and old APIs retiring

Key Vault has two permission models for its data plane:

- **Vault access policies** are the original model: a per-vault list of principals and permissions. Anyone with Contributor on the vault, which is a control-plane role, can edit the access policies and grant themselves data access. That is a well-known privilege escalation path.
- **Azure RBAC** uses data-plane roles such as Key Vault Secrets User, Key Vault Secrets Officer, Key Vault Crypto User and Key Vault Administrator. You can assign them at vault scope or on a single object, and they are governed by the same PIM, access reviews and Policy as everything else.

The facts that change your templates:

- With control-plane **API version 2026-02-01 or later**, **new vaults default to Azure RBAC**: `enableRbacAuthorization` defaults to `true`. To use access policies you must set it to `false` explicitly.
- **Existing vaults are unchanged.**
- **All control-plane API versions before 2026-02-01 retire on 27 February 2027.** The **data plane is unaffected**, so apps reading secrets keep working. Anything that *creates or updates* vaults with an old API version (Bicep, Terraform, scripts, the portal extension in old tooling) is what breaks.
- The tooling that uses the new default is **Azure CLI 2.90+** and **Az PowerShell 16.3+**.

> **Watch out!** Set `enableRbacAuthorization: true` **explicitly** in every template, even though it is now the default for new vaults. Then a redeploy never depends on which API version or default applies. If an existing access-policy vault is redeployed by a template that omits the property, check the current docs for how the omission is treated, rather than finding out in production.

> **Mini-challenge:** Seven people hold Contributor on the resource group of a vault that stores the payment partner's key. Which of them can read the key if the vault uses access policies? And if it uses Azure RBAC?
>
> <details><summary>Answer</summary>
>
> With **access policies**, all seven. Contributor can write the vault's access policies, so any of them can grant themselves Get on secrets and read the key, leaving only a control-plane log entry. With **Azure RBAC**, none of them. Contributor carries no data actions, and it can't create role assignments either, so reading a secret needs a separate data-plane role such as Key Vault Secrets User, which goes through PIM. That one difference is why RBAC became the default.
>
> </details>

#### Soft delete, purge protection and the vault lifecycle

- **Soft delete** keeps deleted vaults and objects recoverable for a retention period of 7 to 90 days (default 90). It is on for all vaults and can't be turned off.
- **Purge protection** stops anyone, including a subscription Owner, from permanently purging a soft-deleted vault or object before retention ends. **Once on, it can't be turned off.** Azure services that use your vault for customer-managed keys require it.

Together they defend against the worst Key Vault incident: someone deletes and purges the vault that holds the customer-managed key for a database, and the database becomes unreadable forever.

```mermaid
stateDiagram-v2
  [*] --> Active: vault created with purge protection
  Active --> SoftDeleted: vault deleted by mistake or by an attacker
  SoftDeleted --> Active: recover within retention days
  SoftDeleted --> Purged: retention ends
  SoftDeleted --> Blocked: purge attempted early
  Blocked --> SoftDeleted: purge refused, data kept
  Purged --> [*]
```

> **Boundary check:** soft delete and purge protection defend against deletion, not against an identity that legitimately reads secrets and leaks them. And purge protection is a one-way door: turn it on in a short-lived dev environment and every deleted vault keeps its name and its retention clock. Use it everywhere that holds real keys, and think before using it on throwaway sandboxes.

A side effect people forget: a soft-deleted vault **still holds its name** for the retention period. If a pipeline deletes `kv-horizon-shop-dev-uks` and recreates it immediately, the create fails because the name is taken. Recover the vault instead, or use a different name in ephemeral environments.

#### When to use it and when not

Use Key Vault when:

- a **secret must exist** and nothing better is available, such as a payment provider's API key or a partner's webhook secret;
- you need **customer-managed keys** for Storage, Azure SQL Database TDE, Cosmos DB, disks or other services;
- you need **TLS certificates** with auto-renewal for App Service, Application Gateway or Front Door;
- you need **signing keys** that the app can use but never export.

Don't use it when:

- the "secret" is a **connection string to an Azure service that accepts Entra tokens**. Delete the secret and use a managed identity. Key Vault is the place for secrets that survive that cleanup, not a better hiding place for ones that shouldn't exist.
- you need **application configuration and feature flags**. Use **App Configuration**, which can hold Key Vault *references* to the few values that are truly secret. It is covered in [Chapter 7](#azs-observability-devops).
- your app would **read a secret on every request**. Key Vault applies throttling limits per vault. Cache secrets in memory and refresh them on rotation events. Check the current service limits page for the numbers.
- you are tempted to have **one vault for everything**. Use one vault per app per environment per region. A shared vault means every identity with access sees every other app's secrets, and one throttled app slows everyone down.

**Managed HSM or Key Vault Premium?** Choose Premium unless something specific requires single tenancy or control of the security domain. Managed HSM costs a fixed amount per hour for the pool whether you use it or not, and it adds an operational duty: if you lose the security domain and its quorum of keys, the HSM's contents can't be recovered.

```mermaid
flowchart TD
  q1{"Does the value need<br/>to exist at all"}
  q2{"Is it a key that must<br/>be HSM-backed"}
  q3{"Single-tenant HSM or<br/>own security domain required"}
  q4{"Does the app need<br/>direct HSM access"}
  mi["Use a managed identity<br/>and delete the secret"]
  std["Key Vault Standard"]
  prem["Key Vault Premium"]
  mhsm["Managed HSM"]
  chsm["Azure Cloud HSM"]
  q1 -->|"no"| mi
  q1 -->|"yes"| q2
  q2 -->|"no"| std
  q2 -->|"yes"| q3
  q3 -->|"no"| prem
  q3 -->|"yes"| q4
  q4 -->|"no"| mhsm
  q4 -->|"yes"| chsm
```

> **Boundary check:** Key Vault protects a secret at rest and controls who may fetch it. Once an app has read it, the secret is an ordinary string in memory, and can end up in logs and crash dumps like any other. Purge protection stops deletion, not a mistaken new version, although older versions stay retrievable.

**Edge cases and exceptions:**

- **Rotation without overlap.** Rotate the payment partner's key and invalidate the old one at once, and every replica still caching the old value fails until it refreshes. Rotate with two valid keys at the partner, then retire the old one.
- **A customer-managed key that disappears.** Disable the key, or remove the Storage account's access to the vault, and the data it encrypts becomes unreadable. That's the point of CMK, and also the risk. Alert on key disable and delete, and keep the access assignments in IaC.
- **Private vault, public runner.** With public access disabled, a pipeline on a public runner can't write secrets. Deploy from private runners, as in [Chapter 7](#azs-observability-devops).
- **Certificates from outside the integrated CAs.** Auto-renewal works with the certificate authorities Key Vault integrates with. Others need a manual renewal and merge, so give them an expiry alert.

#### Production configuration checklist

| Area | Dev/test | Production standard |
|---|---|---|
| SKU | Standard | Standard for secrets and certificates. Premium where keys must be HSM-backed. Managed HSM only on a documented requirement. |
| Granularity | One per app per environment | **One vault per app per environment per region**, for example `kv-horizon-shop-prod-uks` and `kv-horizon-shop-prod-weu` |
| Permission model | RBAC | **RBAC, set explicitly.** A Policy denies `enableRbacAuthorization: false`. |
| API version | 2026-02-01 or later | Every template and module on **2026-02-01 or later** well before **27 February 2027**. Pipelines on Azure CLI 2.90+ or Az PowerShell 16.3+. |
| Roles | Secrets Officer for developers in dev | Apps get **Key Vault Secrets User** or **Crypto User** on their own vault only. Humans get Officer roles through PIM. Nobody holds Key Vault Administrator permanently. |
| Network | Public access with firewall | **Public network access disabled.** A **Private Endpoint** in the spoke with the `privatelink.vaultcore.azure.net` private DNS zone. Allow the trusted Microsoft services bypass only where a service needs it. |
| Deletion | Soft delete (always on) | Soft delete with **90-day retention** and **purge protection on** |
| Rotation | Manual | Expiry dates on every secret. **Near-expiry events** through Event Grid to a rotation function. Certificates auto-renew at a set percentage of their lifetime. |
| Logging | — | `AuditEvent` logs to Log Analytics, and an alert on access from an unexpected identity or a spike in denied requests |
| Threat protection | — | **Defender for Key Vault** on production subscriptions |
| HA and DR | — | Key Vault replicates within the region and to a paired region for read-only failover where one exists. Check the current availability docs for your regions. HorizonCloud still keeps a vault per region, because the UK South and West Europe stacks must run independently. |
| Managed HSM extras | — | Download the **security domain** at activation with a quorum (for example 2 of 3) of RSA key pairs held by different people in different places. Test recovery once a year. |
| Cost traps | — | Billing is per operation. A chatty app that reads a secret per request pays for it and gets throttled. HSM-protected key operations cost more than software keys. Managed HSM is billed hourly per pool. |

#### Reference architecture

```mermaid
flowchart LR
  subgraph spoke["Virtual Network spoke, Shop prod UK South"]
    aca["Azure Container Apps<br/>Shop API"]
    pe["Private Endpoint"]
  end
  kv["Key Vault<br/>kv-horizon-shop-prod-uks"]
  dns["Private DNS zone<br/>privatelink.vaultcore.azure.net"]
  st["Storage Account<br/>CMK from vault"]
  uami["id-horizon-shop-cmk-prod"]
  eg["Event Grid<br/>near-expiry events"]
  fn["Azure Functions<br/>rotation job"]
  la["Log Analytics<br/>AuditEvent"]
  aca --> pe
  pe --> kv
  pe -.-> dns
  st --> uami
  uami --> kv
  kv --> eg
  eg --> fn
  fn --> kv
  kv --> la
```

#### Worked example: splitting the shared vault without breaking checkout

`kv-hzn-shared-prod-uks` held 23 secrets for four apps (illustrative). Rasika's plan moves each app to its own RBAC vault, one app at a time:

| Day | Step | What could go wrong | How it's checked |
|---|---|---|---|
| 1 | Create the four new vaults on API 2026-02-01, RBAC explicit, purge protection on, Private Endpoints | Template still pins an old API version | Pipeline lint fails on any version before 2026-02-01 |
| 2 | Copy each app's secrets into its own vault | A secret copied into the wrong vault | Secret list reviewed against the app's configuration |
| 3 | Grant each app's identity Key Vault Secrets User on its own vault | Assignment not yet effective at deploy | Staging smoke test reads one secret as the app |
| 4 to 7 | Repoint apps one by one, Shop last | Checkout reads an old URI during the sale | App Configuration references updated in Git, rolled out with the release |
| 8 to 21 | Watch the old vault's `AuditEvent` logs | Something unknown still reads it | Any read names the caller. One nightly report job turned up on day 9 |
| 22 | Remove all access, delete the old vault | A late discovery | Soft delete keeps it recoverable for 90 days |

The Policy exemption `kv-shared-migration`, later in this chapter, expires on 31 January 2027. That date is the plan's deadline in writing, not a hope.

#### Configure it

```bash
RG=rg-horizon-shop-prod-uks
KV=kv-horizon-shop-prod-uks

# Requires Azure CLI 2.90 or later for the new default; set RBAC explicitly anyway
az keyvault create -g $RG -n $KV -l uksouth \
  --sku standard \
  --enable-rbac-authorization true \
  --enable-purge-protection true \
  --retention-days 90 \
  --public-network-access Disabled

# Private Endpoint into the spoke subnet
KV_ID=$(az keyvault show -g $RG -n $KV --query id -o tsv)
az network private-endpoint create -g $RG -n pe-$KV \
  --vnet-name vnet-horizon-shop-prod-uks --subnet snet-pe \
  --private-connection-resource-id "$KV_ID" --group-id vault \
  --connection-name pec-$KV

# Find vaults that still use access policies
az keyvault list --query "[?properties.enableRbacAuthorization!=\`true\`].{name:name, rg:resourceGroup}" -o table

# Stream audit logs
az monitor diagnostic-settings create -n to-log-horizon-sec --resource "$KV_ID" \
  --workspace log-horizon-sec-prod-uks \
  --logs '[{"category":"AuditEvent","enabled":true}]'

# Managed HSM: create, then activate by downloading the security domain with a 2-of-3 quorum
az keyvault create --hsm-name mhsm-hzn-pay-prod-uks -g rg-horizon-pay-prod-uks -l uksouth \
  --administrators "<sanika-object-id>" "<rasika-object-id>" --retention-days 90
az keyvault security-domain download --hsm-name mhsm-hzn-pay-prod-uks \
  --sd-wrapping-keys ./sd1.cer ./sd2.cer ./sd3.cer --sd-quorum 2 \
  --security-domain-file ./mhsm-hzn-pay-prod-uks-sd.json
```

The vault in Bicep, on the 2026-02-01 API with every safety property set explicitly. Shape only: check the current API version and property names.

```bicep
param location string = resourceGroup().location
param tenantId string = subscription().tenantId

resource vault 'Microsoft.KeyVault/vaults@2026-02-01' = {
  name: 'kv-horizon-shop-prod-uks'
  location: location
  properties: {
    tenantId: tenantId
    sku: {
      family: 'A'
      name: 'standard'
    }
    enableRbacAuthorization: true
    enableSoftDelete: true
    softDeleteRetentionInDays: 90
    enablePurgeProtection: true
    publicNetworkAccess: 'Disabled'
    networkAcls: {
      defaultAction: 'Deny'
      bypass: 'AzureServices'
    }
  }
}
```

> **Try this yourself:** In a sandbox subscription, create a vault with purge protection on, delete it, and then try `az keyvault purge`. Read the error. Then run `az keyvault recover`. Ten minutes of this is the best way to remember which protection does what.

#### Field notes

> **War story:** Sanika's review found that `kv-hzn-shared-prod-uks` used access policies, and that seven people had Contributor on its resource group "for deployments". Any of them could have added an access policy for themselves and read the payment provider's key, with only a control-plane log entry to show for it. The template behind it pinned `Microsoft.KeyVault/vaults@2023-07-01`, which would have stopped working on 27 February 2027. HorizonCloud split the shared vault into one vault per app, moved them to RBAC, bumped every template to 2026-02-01, and assigned a deny policy so no new access-policy vault can appear.

> **Interview tip:** *"What happens on 27 February 2027 to a pipeline whose Bicep still deploys `Microsoft.KeyVault/vaults@2023-07-01`?"* One line: its control-plane calls fail because every API version before 2026-02-01 retires that day, while apps reading secrets through the data plane carry on, so bump the API version and set `enableRbacAuthorization` explicitly.

> **Mini-challenge:** Learn's media Storage account uses a customer-managed key in `kv-horizon-learn-prod-uks`. A contractor's clean-up script deletes the vault on a Saturday. Purge protection is on. What do learners see, and how do you recover?
>
> <details><summary>Answer</summary>
>
> Once Storage can no longer reach the key, requests to the encrypted data start failing, so videos stop playing. Check the current docs for how long the service keeps working on a cached key. Recovery is quick because the vault is only soft-deleted: run `az keyvault recover`, and the key comes back with its access settings. Without purge protection, a purge would have made the data **permanently** unreadable. Afterwards, stop it happening again: a delete lock or Deployment Stack deny settings on the vault, and the contractor's role through PIM rather than standing.
>
> </details>

> 🔗 **Deep dive:** Object types, the access-model escalation path and rotation are in [Key Vault: for the secrets that must exist](#sec-managed-identity/h-key-vault-for-the-secrets-that-must-exist), with a reusable [Key Vault standard](#sec-managed-identity/h-template-3-key-vault-standard). The RBAC change is an interview question in [Q32 of the Security Tier 2 bank](#sec-interview-tier2/h-q32-key-vault-azure-rbac-or-access-policies-what-changed-recently). For mounting secrets into pods, see [The Secrets Store CSI driver: Key Vault as a volume](#k8s-secrets-config/h-the-secrets-store-csi-driver-key-vault-as-a-volume).

---
### Microsoft Defender for Cloud

#### What it is and the problem it solves

**In plain English:** Defender for Cloud does two jobs. It checks your Azure set-up against a security checklist and gives you a score. And, for the plans you pay for, it watches your workloads for live attacks and raises alerts.

**Microsoft Defender for Cloud** is Azure's cloud-native application protection platform. It does two jobs that are easy to confuse:

1. **Cloud security posture management (CSPM)** answers "is everything configured safely?". It continuously assesses your resources against a benchmark, gives you a **secure score**, lists recommendations, and maps findings to regulatory standards.
2. **Cloud workload protection (CWP)** answers "is something attacking us right now?". Per-workload plans watch servers, containers, storage, databases, APIs, Key Vault, App Service and AI services, and raise **security alerts**.

**The everyday analogy:** a building. CSPM is the building inspector who walks round once a day with a clipboard: the fire door on floor 3 is propped open, the alarm panel on floor 5 has no battery. CWP is the guard on each floor who reacts when someone actually tries a door at 03:00. You need the inspector everywhere. You hire guards for the floors that hold something valuable.

Where the analogy breaks: this inspector writes the report but never fixes the door, and this guard sounds the alarm but doesn't chase anyone. Fixing is Policy and your teams. Chasing is Sentinel and the on-call rota.

The plans, by name:

| Group | Plan | Notes |
|---|---|---|
| Posture | **Foundational CSPM** | **Free.** Secure score, recommendations against the Microsoft cloud security benchmark, asset inventory |
| Posture | **Defender CSPM** | Paid. Adds deeper analysis such as attack paths and the cloud security explorer, agentless scanning and governance features. It is also where **CIEM** (permissions management) now lives, after Entra Permissions Management retired. Check the current plan comparison for exactly what each plan includes. |
| Workload | **Defender for Servers Plan 1 and Plan 2** | Plan 2 adds more than Plan 1. Check the current comparison. |
| Workload | **Defender for Containers** | Billed per worker-node vCore. Posture, agentless and registry vulnerability assessment, runtime threat detection through a sensor, and an admission controller |
| Workload | **Defender for Storage** | Activity monitoring, plus **malware scanning** of uploaded blobs |
| Workload | **Defender for Databases** | Azure SQL, open-source relational databases and Cosmos DB |
| Workload | **Defender for AI Services** | Billed per 1,000 tokens. Threat protection for AI workloads. Check the current docs for the detections it covers. |
| Workload | **Defender for APIs** | Plans 1 to 5. Check which plan matches your API traffic. |
| Workload | **Defender for App Service** and **Defender for Key Vault** | Threat detection for those services |

> **Watch out!** This chapter quotes **no prices**. Defender's billing units differ by plan: per server per hour, per vCore, per storage account plus scanned data, per 1,000 tokens, or per API call tier. They change often. Before Jeevan approves a plan, price it against your own inventory on the current pricing page.

#### When to use it and when not

Use it:

- **everywhere for posture.** Foundational CSPM is free, and it is the fastest way to answer "what's our current posture score?" on the questionnaire.
- with **Defender CSPM on production subscriptions**, when you need attack-path context ("this VM with a critical vulnerability is internet-facing *and* has a managed identity with access to the customer database") rather than a flat list of 400 findings;
- with **workload plans where the asset is valuable or exposed**: VMs and AKS nodes, Storage accounts that accept uploads from the internet, production databases, Key Vault, public APIs and AI endpoints.

Don't use it as:

- **A SIEM.** Defender raises alerts. **Microsoft Sentinel** correlates them with identity, network and application logs, runs hunting queries and automates response. Send Defender's alerts to Sentinel rather than expecting Defender to be your security operations centre.
- **An enforcement tool.** Defender *recommends*. **Azure Policy** *enforces*. Defender's benchmark is itself delivered as a Policy initiative, but setting a recommendation to "deny" is a Policy decision.
- **A licence to switch everything on in dev.** Turning on Defender for Servers Plan 2 across 60 short-lived dev VMs is a common and avoidable bill.

If you already run a third-party CNAPP, decide on purpose. Keep Foundational CSPM, because it is free and feeds Azure-native tooling, and avoid paying twice for the same workload protection.

> **Boundary check:** Defender tells you what's wrong and what looks hostile. It doesn't stop a bad deployment, and it doesn't own the response. The secure score measures coverage of a benchmark, not safety: 78% with the wrong 22% missing can be worse than 60%. And it only sees the subscriptions and workloads where its plans are on.

**Edge cases and exceptions:**

- **Exemptions inflate the score.** Exempting a recommendation raises the score without fixing anything. Give every exemption a reason, an owner and an expiry date, and report the exempted count next to the score.
- **The malware scanning cap.** Once an account reaches its monthly scanning cap, further uploads aren't scanned until the next month. Alert on the cap, and size it to real upload volume.
- **Alert fatigue.** Hundreds of low-severity alerts train people to ignore the high ones. Route by severity, and use suppression rules only with a written reason.
- **Agentless isn't runtime.** Agentless scanning finds vulnerable images and disks. Spotting a live attack inside a container needs the Defender sensor on the cluster.

#### Production configuration checklist

| Area | Standard |
|---|---|
| Scope | Plans enabled **at management group scope through Policy or IaC**, so every new subscription is covered from day one |
| Posture | Foundational CSPM everywhere. **Defender CSPM** on production subscriptions. Secure score reviewed monthly, with an owner and a target. |
| Servers | Plan 1 or Plan 2 on production VMs and AKS nodes, chosen on the current plan comparison. Off, or Plan 1, in sandboxes. |
| Containers | Defender for Containers on production AKS clusters, with the sensor deployed and registry scanning on the container registry |
| Storage | Defender for Storage on accounts that hold customer data or accept uploads. **Malware scanning on upload containers**, with a monthly scanning cap per account. Decide what happens to a malicious blob: tag it, or move or delete it automatically. Check the current options. |
| Data | Defender for Databases on production SQL, PostgreSQL and Cosmos DB |
| Secrets and APIs | Defender for Key Vault on production vaults. Defender for APIs on API Management instances that face the internet, with a plan sized to your traffic. |
| AI | Defender for AI Services on Foundry and Azure OpenAI endpoints that face users |
| Alert routing | **Security contacts set explicitly** (a shared security mailbox and on-call), not left to "subscription owners" |
| Export | **Continuous export** of alerts and recommendations to Log Analytics or Event Hubs. **Sentinel** connected to Defender for Cloud. |
| Standards | Regulatory compliance standards added that matter to you, for example ISO 27001 or PCI DSS v4.0.1, so the dashboard maps findings to controls |
| Exemptions | Recommendations exempted only with a reason, an owner and an expiry date |
| Cost traps | Plans left on in dev and sandbox. Malware scanning without a cap. A Defender for APIs plan sized for traffic you don't have. Log Analytics ingestion from continuous export. |

#### Reference architecture

Defender plans are switched on at the management group by Policy. Alerts and recommendations flow to `log-horizon-sec-prod-uks`, the security Log Analytics workspace in the Security subscription, where Sentinel and the on-call rota pick them up. It is deliberately separate from the operations workspace `log-horizon-prod-uks` ([Chapter 7](#azs-observability-devops)): Sentinel runs on it, Sanika's team owns its access and retention, and product teams who can read their own app logs must not be able to read, or purge, sign-in and audit records.

```mermaid
flowchart LR
  subgraph lz["Landing zone subscriptions"]
    aks["Azure Kubernetes Service"]
    st["Storage Account<br/>Learn uploads"]
    sql["Azure SQL Database"]
    kv["Key Vault"]
    apim["API Management"]
  end
  pol["Azure Policy<br/>enable Defender plans"]
  mdc["Microsoft Defender for Cloud<br/>CSPM and workload plans"]
  subgraph secsub["Security subscription"]
    la["Log Analytics"]
    sent["Microsoft Sentinel"]
  end
  la2["Logic Apps<br/>Teams and on-call"]
  pol --> mdc
  aks --> mdc
  st --> mdc
  sql --> mdc
  kv --> mdc
  apim --> mdc
  mdc -->|"continuous export"| la
  la --> sent
  sent --> la2
```

Where an alert goes after Defender raises it decides whether anyone acts on it. This is the path HorizonCloud set up for malware found in an upload.

```mermaid
sequenceDiagram
  participant A as Course author
  participant S as Learn upload storage
  participant D as Defender for Storage
  participant L as Log Analytics and Sentinel
  participant O as On-call security engineer
  A->>S: Upload course-pack.zip
  S->>D: Scan on upload
  D-->>S: Malicious, blob tagged and moved to quarantine
  D->>L: Security alert through continuous export
  L->>O: Incident created and paged
  O->>A: Contact author, check the laptop
  O->>L: Close incident with notes
```

#### Worked example: from 400 findings to the five that matter

In Sanika's first week on Foundational CSPM, the dashboard shows 412 recommendations and a secure score of 41% (illustrative). Reading them top to bottom would take a month. Instead she sorts by the score each fix recovers, and asks one question of each: "does this lead to customer data?"

| Finding | Leads to customer data? | Fix | Owner |
|---|---|---|---|
| Storage account allows anonymous blob read | Yes, directly | Anonymous access off, enforced by Policy; see [Chapter 3](#azs-storage) | Rasika |
| Storage key in a Function app setting | Yes: anyone who can read app settings gets full access to Learn media | Managed identity, then shared key off | Mangesh |
| Key Vault without purge protection | Indirectly: losing the CMK loses the data | New vaults, purge protection on | Rasika |
| Owners without phishing-resistant MFA | Yes: one phished admin reaches everything | Conditional Access and PIM | Sanika |
| Defender plans off on production | It's the alarm system | Plans by asset value | Jeevan prices, Sanika enables |

Two weeks later the score is 63%. More important, Defender CSPM's attack-path view no longer shows a route from the internet to learner data. That's the sentence that goes in the questionnaire, with the score as supporting evidence.

#### Configure it

```bash
SUB=<shop-prod-subscription-id>
az account set --subscription $SUB

# Posture: Defender CSPM on the production subscription
az security pricing create -n CloudPosture --tier standard

# Workload plans
az security pricing create -n VirtualMachines --tier standard --subplan P2
az security pricing create -n Containers --tier standard
az security pricing create -n KeyVaults --tier standard

# Defender for Storage with on-upload malware scanning and a cap (shape only; check extension names)
az security pricing create -n StorageAccounts --tier standard --subplan DefenderForStorageV2 \
  --extensions name=OnUploadMalwareScanning isEnabled=True \
    additionalExtensionProperties='{"CapGBPerMonthPerStorageAccount":"5000"}'

# What is on, and what the score is
az security pricing list --query "value[].{plan:name, tier:pricingTier, sub:subPlan}" -o table
az security secure-scores list -o table
```

The same plans in Bicep at subscription scope. Shape only: check the current API version, plan names and sub-plan values.

```bicep
targetScope = 'subscription'

resource cspm 'Microsoft.Security/pricings@2024-01-01' = {
  name: 'CloudPosture'
  properties: {
    pricingTier: 'Standard'
  }
}

resource servers 'Microsoft.Security/pricings@2024-01-01' = {
  name: 'VirtualMachines'
  properties: {
    pricingTier: 'Standard'
    subPlan: 'P2'
  }
}

resource storage 'Microsoft.Security/pricings@2024-01-01' = {
  name: 'StorageAccounts'
  properties: {
    pricingTier: 'Standard'
    subPlan: 'DefenderForStorageV2'
    extensions: [
      {
        name: 'OnUploadMalwareScanning'
        isEnabled: 'True'
        additionalExtensionProperties: {
          CapGBPerMonthPerStorageAccount: '5000'
        }
      }
    ]
  }
}
```

In a landing zone, you normally don't run these per subscription. The Azure Landing Zones accelerators assign built-in `deployIfNotExists` policies at the management group that turn on the plans you choose. You then change one parameter file, not 30 subscriptions.

> **Try this yourself:** In a sandbox subscription with only Foundational CSPM, open Defender for Cloud and sort the recommendations by the secure score they would recover. Fix the top three and watch the score move the next day. That is the conversation you'll have with Kaustubh every month.

#### Field notes

> **War story:** In the first week after HorizonCloud turned on Defender for Storage, malware scanning flagged an infected zip that a course author had uploaded from a compromised home laptop. Defender did its job. The alert went to the default recipients, the subscription Owners. Two days earlier those standing Owner roles had been moved into PIM, so the notification reached nobody. Sanika found it two days later while reviewing the dashboard. Nobody had done anything wrong; the two changes were each sensible on their own. HorizonCloud now sets security contacts explicitly, exports every alert to Sentinel, and moves malicious blobs to a quarantine container automatically.

> **Interview tip:** *"Foundational CSPM versus Defender CSPM, in one line?"* Foundational CSPM is the free, always-on benchmark assessment with a secure score, while Defender CSPM is the paid plan that adds context such as attack paths, agentless scanning and permissions management, so you fix the findings that actually lead somewhere.

> **Mini-challenge:** A month after Rasika enables Defender plans by Policy at the Landing zones management group, Jeevan sees the Defender line on the invoice triple. Sandbox is a separate management group. What's the most likely cause, and what do you check first?
>
> <details><summary>Answer</summary>
>
> Landing zones contains the dev and test subscriptions as well as production, so they got the production plans too. Servers Plan 2 on dozens of short-lived dev VMs, and malware scanning on test upload accounts, are the usual suspects. First check: `az security pricing list` in each subscription, to see which plans are on where. The fix is to give the dev and test subscriptions their own assignment parameters, Foundational CSPM plus Plan 1 at most, rather than switching plans off by hand, which Policy would undo.
>
> </details>

> 🔗 **Deep dive:** Defender in a platform operations baseline is in [Defender for Cloud at the platform level](#az-ops-hybrid/h-defender-for-cloud-at-the-platform-level). How it fits with code scanning is in [GitHub Advanced Security, its Azure DevOps sibling, and Defender for Cloud](#sec-devsecops/h-github-advanced-security-its-azure-devops-sibling-and-defender-for-cloud), and the AKS plan is in [Defender for Containers: the alarm system](#k8s-security/h-defender-for-containers-the-alarm-system). Alert routing and incident handling are covered in the Observability and SRE track, starting at [its story page](#sre-story).

---

### Azure Policy

#### What it is and the problem it solves

**In plain English:** Azure Policy is a set of rules Azure checks every time anyone creates or changes a resource. It can refuse the change, quietly fix it, or simply record that a rule was broken.

**Azure Policy** evaluates every create and update request to Azure Resource Manager, and every existing resource, against rules you define. It can block a non-compliant request, change it, record it, or deploy something alongside it.

**The everyday analogy:** a town's building regulations. RBAC decides *who* may build. Policy decides *what* may be built: no extension higher than two storeys, every new house gets a smoke alarm, nothing built in the flood plain. Some rules are enforced at the planning office before building starts (`deny`). Some are reported by an inspector afterwards (`audit`). Some are fixed automatically, like the council fitting a smoke alarm to every new house (`deployIfNotExists` and `modify`).

Where the analogy breaks: a planning office reads each application once. Policy also re-inspects everything already built, on a schedule. A rule assigned today can turn hundreds of existing resources non-compliant overnight, even though nobody changed them.

There are **11 effects**: `addToNetworkGroup`, `append`, `audit`, `auditIfNotExists`, `deny`, `denyAction`, `deployIfNotExists`, `disabled`, `manual`, `modify` and `mutate`. (`addToNetworkSecurityGroup` doesn't exist. The real effect is `addToNetworkGroup`, used by Azure Virtual Network Manager.)

Azure evaluates them in a fixed order: `disabled`, then `append` and `modify`, then `deny`, then `audit`, then `manual`, then `auditIfNotExists`, and `denyAction` last. After the resource provider succeeds, `auditIfNotExists` and `deployIfNotExists` run.

The building blocks:

- a **definition** is one rule;
- an **initiative** (policy set) is a bundle of rules, such as the Microsoft cloud security benchmark that Defender for Cloud uses;
- an **assignment** applies a definition or initiative at a scope (management group, subscription or resource group), with parameters and an **enforcement mode**;
- an **exemption** excuses a scope from an assignment, as a *waiver* or *mitigated*, ideally with an expiry date;
- a **remediation task** applies `deployIfNotExists` or `modify` to resources that already exist, using the assignment's managed identity.

**Azure Blueprints is retiring**, and the dates have moved:

- 31 July 2026: no new definitions or versions.
- 31 October 2026: no edits to definitions and no new assignments.
- **31 December 2026: no edits to assignments.** That's four weeks from now.
- **31 January 2027: the API is off, and remaining blueprint locks (deny assignments) are removed.**

The replacement is **Template Specs** (artefacts and versioning) plus **Deployment Stacks** (assignment, lifecycle and deny settings). Stacks are the preferred option, and have been GA since May 2024. If you rely on blueprint locks to protect a hub network, those protections disappear on 31 January 2027 unless a stack's deny settings replace them first.

#### When to use it and when not

Use Azure Policy for:

- **guardrails on resource configuration**: allowed regions (UK South and West Europe for HorizonCloud's data residency), no public network access on data services, TLS 1.2 minimum, Key Vault RBAC only, shared key access off on Storage;
- **automatic baseline deployment**: diagnostic settings to Log Analytics, Defender plans, and the Defender for Containers sensor, through `deployIfNotExists`;
- **tagging**: requiring or inheriting `costCentre` and `product` tags with `modify`, so Jeevan's cost reports split cleanly;
- **compliance evidence**: a dashboard that shows the auditor which resources meet which control, over time.

Don't use it for:

- **Who can do what.** That's RBAC and PIM.
- **Protecting specific resources from deletion by admins.** Use Deployment Stacks deny settings or resource locks. Policy's `denyAction` can block delete actions in some cases, but read its limits first.
- **Sign-in conditions.** That's Conditional Access.
- **Application behaviour and most data-plane operations.** Policy sees ARM requests and resource properties, not what your app does with a database row. Some resource providers expose data-plane modes, such as Key Vault object properties and AKS through Gatekeeper, but treat those as specific features, not a general rule.

**Compared with its siblings:** RBAC is *who*. Policy is *what*. Locks and Deployment Stack deny settings are *don't touch this*. Defender for Cloud *assesses* and recommends, and it uses Policy to do the assessing.

> **Boundary check:** Policy judges Resource Manager requests and resource properties. It can't see inside a VM, an app or a database row. `deny` stops new and updated resources only: existing ones are reported, not removed. And Policy can't grant anyone access. It only constrains what those with access can build.

**Edge cases and exceptions:**

- **No alias, no rule.** You can only write a condition on a property that has a Policy alias. Check with `az provider show` or the built-in definitions before promising a rule.
- **`Indexed` mode skips some types.** It evaluates only resources that support tags and location. Rules about resource groups, or types without location, need mode `All`.
- **Exemptions at too wide a scope.** An exemption on a subscription excuses everything in it, for every resource created later too. Exempt the smallest scope, with an expiry.
- **Remediation without roles.** A `deployIfNotExists` assignment whose identity lacks the roles in the definition reports non-compliance, and its remediation tasks fail. Grant exactly the roles the definition lists.

#### Production configuration checklist

| Area | Standard |
|---|---|
| Scope | Assign at **management groups**: the intermediate root for global rules, Landing zones for workload rules, Sandbox for lighter rules. Avoid subscription-level one-offs. |
| Source | **Built-in definitions first.** Custom definitions only where no built-in exists, kept in a policy-as-code repository with pull request review |
| Rollout | New assignments start with `enforcementMode: DoNotEnforce` or the `audit` effect. Read the compliance results, tell the teams, then switch to `deny`. Parameterise the effect so the switch is a one-line change. |
| Remediation identity | `deployIfNotExists` and `modify` assignments have a **managed identity** (user-assigned for repeatability) with only the roles the definitions list |
| Exemptions | Every exemption has a category, a reason, an owner and an **expiry date**. Review them monthly. |
| Baseline | Allowed locations; deny public network access on Storage, Key Vault, SQL and Cosmos DB; Key Vault RBAC only; Storage shared key off; minimum TLS; diagnostic settings deployed; required tags; Defender plans enabled |
| Blueprints | Inventory any remaining assignments and **replace locks with Deployment Stack deny settings before 31 January 2027** |
| Evaluation | Know that compliance results lag. New and updated resources are evaluated quickly, but a full scan of existing resources runs on a schedule. Use an on-demand scan in pipelines. Check the current docs for timings. |
| Cost | Policy on Azure resources is free. Some features for hybrid machines, such as machine configuration on Arc servers, may be billed, so check current pricing. |
| Traps | `modify` or `append` on resources managed by Terraform or Bicep causes drift and endless plan diffs, so write the fix into the template too. A `deny` assigned straight to Enforce breaks pipelines without warning. |

> **Aha!** The safest way to roll out a `deny` policy is to make it boring. Run it in audit for two weeks, publish the list of non-compliant resources with their owners, fix them, and only then flip the parameter. If anyone is surprised when it starts denying, the rollout was too fast.

#### Reference architecture

HorizonCloud's management group hierarchy follows the Azure Landing Zones design, including the Security management group announced in July 2025. Each level carries the initiatives that apply to everything beneath it.

```mermaid
flowchart TD
  root["Intermediate root mg-horizon<br/>allowed locations, MCSB audit"]
  plat["Platform<br/>diagnostics to central workspace"]
  sec["Security<br/>Sentinel subscription"]
  conn["Connectivity<br/>hub network, stack deny settings"]
  ident["Identity"]
  mgmt["Management"]
  lz["Landing zones<br/>deny public data endpoints, KV RBAC"]
  corp["Corp<br/>no public IPs"]
  online["Online<br/>WAF required on public apps"]
  sbx["Sandbox<br/>audit only, budget caps"]
  root --> plat
  root --> lz
  root --> sbx
  plat --> sec
  plat --> conn
  plat --> ident
  plat --> mgmt
  lz --> corp
  lz --> online
```

The order of checks for a single request shows why a `modify` policy can fix something that a `deny` policy would otherwise block.

```mermaid
sequenceDiagram
  participant C as Pipeline
  participant R as Azure Resource Manager
  participant P as Azure Policy
  participant RP as Resource provider
  C->>R: PUT Storage account
  R->>R: RBAC check for the caller
  R->>P: Evaluate assignments for the request
  P->>P: append and modify change the payload
  P->>P: deny checks the changed payload
  P->>P: audit records the result
  P-->>R: Allowed
  R->>RP: Create Storage account
  RP-->>R: Succeeded
  R->>P: Run auditIfNotExists and deployIfNotExists
  P->>RP: Deploy diagnostic settings with the assignment identity
```

#### Worked example: "no public data endpoints", without another Friday

After the month-6 Friday failure in the field notes below, Rasika reran the same rule the boring way. The counts are illustrative.

| When | Step | Result |
|---|---|---|
| Week 0, Monday | Assign with the effect parameter set to `Audit` at Landing zones | No deployment can fail |
| Week 0, Wednesday | Read compliance results | 37 non-compliant resources across 9 owners, including every diagnostics account from Mangesh's old template module |
| Week 1 | Publish the list with owners and a how-to page; fix the shared template module so it's private by default | 31 fixed by their owners |
| Week 2 | Time-boxed exemptions for the rest, such as a storage account serving a public static site on purpose | 6 exemptions, each with a reason and an expiry |
| Week 3, Tuesday 10:00 | Announce, then change the parameter to `Deny` | One line in the parameter file |
| Week 4 | First real denial: a new test account in a feature branch | The error message names the policy, and its description links to the how-to page. Fixed in ten minutes |

The rule was the same rule that failed on a Friday. The rollout was different, and that made it uneventful.

#### Configure it

A custom definition that denies Key Vaults without RBAC, with the effect as a parameter. Shape only: check the alias name with `az provider show` or the Policy extension in VS Code.

```bicep
targetScope = 'managementGroup'

resource kvRbacOnly 'Microsoft.Authorization/policyDefinitions@2023-04-01' = {
  name: 'horizon-kv-rbac-only'
  properties: {
    displayName: 'Key Vault must use the Azure RBAC permission model'
    policyType: 'Custom'
    mode: 'Indexed'
    parameters: {
      effect: {
        type: 'String'
        allowedValues: [ 'Audit', 'Deny', 'Disabled' ]
        defaultValue: 'Audit'
      }
    }
    policyRule: {
      if: {
        allOf: [
          { field: 'type', equals: 'Microsoft.KeyVault/vaults' }
          { field: 'Microsoft.KeyVault/vaults/enableRbacAuthorization', notEquals: true }
        ]
      }
      then: {
        effect: '[parameters(\'effect\')]'
      }
    }
  }
}
```

Notice that this rule also catches a request that leaves the property out, because a missing field is not equal to `true`. That is deliberate. It forces every template to set `enableRbacAuthorization: true` explicitly, which matches the Key Vault standard above. A built-in definition for the same rule also exists, so check whether it fits before you keep a custom one.

Assignments, remediation and an exemption with the CLI:

```bash
MG=/providers/Microsoft.Management/managementGroups/mg-horizon-landingzones

# Assign the custom rule in audit first
az policy assignment create --name kv-rbac-only --scope $MG \
  --policy "/providers/Microsoft.Management/managementGroups/mg-horizon/providers/Microsoft.Authorization/policyDefinitions/horizon-kv-rbac-only" \
  --params '{"effect":{"value":"Audit"}}'

# Built-in "Allowed locations" (check the definition ID in your tenant)
az policy assignment create --name allowed-locations \
  --scope /providers/Microsoft.Management/managementGroups/mg-horizon \
  --policy e56962a6-4747-49cd-b67b-bf8b01975c4c \
  --params '{"listOfAllowedLocations":{"value":["uksouth","westeurope"]}}' \
  --enforcement-mode DoNotEnforce

# A deployIfNotExists initiative needs an identity and a location for it
az policy assignment create --name diag-to-law --scope $MG \
  --policy-set-definition "<diagnostics-initiative-id>" \
  --mi-user-assigned "/subscriptions/<sub>/resourceGroups/rg-horizon-identity-prod-uks/providers/Microsoft.ManagedIdentity/userAssignedIdentities/id-horizon-policy-remediation" \
  --location uksouth

# Fix what already exists
az policy remediation create --name diag-backfill --management-group mg-horizon-landingzones \
  --policy-assignment diag-to-law --resource-discovery-mode ReEvaluateCompliance

# A time-boxed exemption for the legacy shared vault while it is split up
az policy exemption create --name kv-shared-migration \
  --policy-assignment "$MG/providers/Microsoft.Authorization/policyAssignments/kv-rbac-only" \
  --exemption-category Waiver --expires-on 2027-01-31T00:00:00Z \
  --scope "/subscriptions/<sub>/resourceGroups/rg-horizon-shared-prod-uks" \
  --description "Shared vault being split per app; owner Rasika"

# Ask for a fresh compliance scan from a pipeline
az policy state trigger-scan --resource-group rg-horizon-shop-prod-uks
```

> **Mini-challenge:** HorizonCloud's hub network is protected by a blueprint lock created in month 1. It is now December 2026. What happens on 31 January 2027, and what should Rasika do this month?
>
> <details><summary>Answer</summary>
>
> On 31 January 2027 the Blueprints API is switched off and any remaining blueprint locks (deny assignments) are removed, so the hub loses its protection silently. From 31 December 2026 the assignment can't even be edited. This month, Rasika should redeploy the hub as a **Deployment Stack** with `denySettings.mode` set to `denyWriteAndDelete` (or `denyDelete`), excluding the platform pipeline's identity, confirm that the stack's deny assignment is in place, and only then remove the blueprint assignment.
>
> </details>

#### Field notes

> **War story:** In month 6, someone assigned "Storage accounts should disable public network access" with the `deny` effect at the Landing zones management group at 17:30 on a Friday. Twenty minutes later, Mangesh's hotfix for a broken checkout page failed to deploy, because his template created a small Storage account for diagnostics with the default public access. The error message named the policy, but he had never heard of it. The policy was right, and so was Mangesh. The rollout was the problem. HorizonCloud's rule is now: two weeks in audit, a published list of affected resources and owners, an announcement, then deny. Each assignment's description links to a page that explains how to comply.

> **Interview tip:** *"Your organisation still uses Azure Blueprints. What's the deadline, and what replaces it?"* One line: the API goes off and blueprint locks are removed on 31 January 2027 (new assignments have been blocked since 31 October 2026), so move artefacts to Template Specs and assignments and locks to Deployment Stacks with deny settings.

> **Mini-challenge:** Rasika assigns a `modify` policy that adds a `costCentre` tag to every resource group. Within a day, the Learn team complains that every Bicep what-if and every Terraform plan now shows changes they didn't make. Who's right, and what's the lasting fix?
>
> <details><summary>Answer</summary>
>
> Both. The policy did its job, and the templates now disagree with what's deployed: each run wants to remove the tag that Policy keeps adding back, so the diff never goes away. The lasting fix is to write the tag into the templates too, from the same parameter, so the policy becomes a safety net that rarely fires. For Terraform, don't reach for ignoring tag changes as a shortcut; it hides real drift. The rule of thumb: `modify` catches what the templates missed, and the templates should miss almost nothing.
>
> </details>

> 🔗 **Deep dive:** The full treatment is in [Azure Policy, RBAC and deployment stacks](#az-governance-policy), especially [All eleven effects](#az-governance-policy/h-all-eleven-effects), [The order Azure evaluates effects in](#az-governance-policy/h-the-order-azure-evaluates-effects-in), [deployIfNotExists and modify: remediation with a managed identity](#az-governance-policy/h-deployifnotexists-and-modify-remediation-with-a-managed-identity), [Blueprints: what is retiring and when](#az-governance-policy/h-blueprints-what-is-retiring-and-when) and [Deployment stacks: lifecycle plus deny settings](#az-governance-policy/h-deployment-stacks-lifecycle-plus-deny-settings). The policy-as-code pipeline is in [The policy-as-code pipeline](#az-governance-policy/h-the-policy-as-code-pipeline).

---
### Microsoft Purview

#### What it is and the problem it solves

**In plain English:** Purview finds and labels sensitive information in Microsoft 365 and other covered places, stops it leaving where it shouldn't, and keeps an audit trail. A separate half of Purview, the data catalogue, is retiring.

**Microsoft Purview** is a family of Microsoft products for data security, compliance and data governance. The name covers several quite different solutions, and since November 2026 the most important thing to know is **which part of Purview you mean**.

**The everyday analogy:** think of Purview as a large public records office with three departments:

1. **The marking room (data security).** Clerks stamp every document Public, General, Confidential or Highly Confidential, and the stamp travels with the document. Guards at the exits stop Highly Confidential papers from leaving in someone's bag.
   - **Information Protection** covers sensitive information types, classification and **sensitivity labels**, which can encrypt and mark files and emails.
   - **Data Loss Prevention (DLP)** covers policies that detect and block sensitive data leaving through email, Teams, SharePoint, endpoints and other covered locations.
   - **Data Security Posture Management (DSPM)** and **DSPM for AI** give a posture view over sensitive data, and over how that data flows into AI apps such as Microsoft 365 Copilot.
2. **The archive and evidence room (compliance).** This department keeps the records an auditor or investigator asks for. **Audit** records user and admin activity. The wider Purview compliance family also includes eDiscovery, data lifecycle and records management, Insider Risk Management, Communication Compliance and Compliance Manager.
3. **The catalogue room (data governance).** This holds the **Unified Catalog**, the **Data Map**, workflows and the classic Azure Purview governance experience. It is the card index of every dataset, its owner, glossary terms, lineage and data quality.

Where the analogy breaks: in a records office a clerk reads every page before stamping it. Purview's automatic classification matches patterns, so it misses personal data that doesn't look like a pattern, and flags numbers that only look like one. Labels chosen by people still matter.

**The catalogue room is closing.** These are the precise facts:

- On **12 November 2026**, Microsoft announced the **retirement of Microsoft Purview data governance**: **Unified Catalog, Data Map, Workflows and classic Azure Purview governance**.
- **End of support is 12 November 2027.**
- **No new Purview data governance accounts can be created.** Existing capabilities are in **maintenance mode** until the end date.
- Both the new portal (`purview.microsoft.com`) and the classic governance portal (`web.purview.azure.com`) follow the 2027-11-12 date for their governance parts.
- Microsoft is consolidating data governance in **Microsoft Fabric**, with the **OneLake catalog** as the foundation. Its **Govern** area covers Fabric domains, endorsement (promoted, certified and master data) and governance insights.
- Unified Catalog concepts such as governance domains, data products, glossary terms, critical data elements, OKRs, health controls, **data quality** and access policies are still documented, but they are retiring with it. That includes data quality features that only became GA in 2026. No tutorial should present Unified Catalog as a forward-looking choice.

**The other two rooms stay open.** The announcement states that Purview **data security and compliance**, including **classification, sensitivity labels and DLP**, are **not affected**. Fabric's own documentation describes Purview supplying information protection, DLP, audit and compliance on top of OneLake. For any other individual compliance solution you rely on, confirm its status in the current announcement rather than assuming. The retirement as announced is scoped to data governance.

**A naming note for DSPM for AI.** It was called **"AI Hub"** during preview, and was renamed **Data Security Posture Management for AI** when it became GA at Ignite in November 2024. "Purview AI Hub" is now only the old name. A newer, unified **DSPM** experience is in preview. It renames the older experiences to "DSPM (classic)" and "DSPM for AI (classic)", but the date of that change is not confirmed, so check which experience your tenant shows.

#### When to use it and when not

Use Purview's data security and compliance solutions when:

- you hold **personal data** (shoppers' addresses, learners' names and progress, employee records) in Microsoft 365, Fabric or other covered locations, and you must show the insurer that it's classified and protected;
- you need **DLP**, for example to stop a spreadsheet of learner records being emailed outside the company or pasted into an unapproved AI tool;
- staff use **Microsoft 365 Copilot or other AI apps**, and you need DSPM for AI to see which sensitive data flows into prompts and responses;
- an investigation or a legal request needs **audit** records of who accessed or shared what.

Don't use Purview for:

- **A new data catalogue.** Don't start Unified Catalog or Data Map in December 2026. Use the **OneLake catalog** for Fabric estates, and **Unity Catalog** for Azure Databricks estates.
- **Application authorisation.** A sensitivity label on a file doesn't replace RBAC on a Storage container, or row-level security in a database. Labels protect documents and emails. Your app still has to check who may see which row.
- **Custom applications you haven't checked.** Which custom apps and Foundry-based agents DSPM for AI can observe has changed through 2025 and 2026, so check the current docs before you count on it for Horizon Insights' assistant. Keep your own redaction and logging as the primary control there.

**Compared with its siblings:** Defender for Cloud protects **resources** (is the Storage account exposed?). Purview protects **the data inside them** (is this file a learner export, and is it leaving?). Azure Policy enforces **resource configuration**. Entra decides **who** gets in.

> **Boundary check:** Purview protects files, emails and covered data stores, not the rows inside your application's database, and a label doesn't control who can query a table. DLP only sees the locations it covers and you've licensed. A learner export copied to an unmanaged device or an uncovered SaaS tool is outside its view.

**Edge cases and exceptions:**

- **Look-alike numbers.** A 16-digit order number can look like a card number. Use the built-in types, which check digits and nearby keywords, and a minimum count, as in the NINO rule below.
- **Encryption hides content from other tools.** Services that index or process files may not read encrypted documents. Encrypt only the top label, and test search and partner access first.
- **Users can lower a label.** Downgrades can be allowed with a justification. Require one, and review downgrades from Highly Confidential every month.
- **Maintenance mode isn't standing still.** Existing governance accounts keep billing for capacity and scans until you delete them. Stop scans you no longer need now, not in November 2027.

#### Production configuration checklist

| Area | Standard |
|---|---|
| Licensing | Information protection, DLP, audit and DSPM features depend on Microsoft 365 or Purview licensing, and some use pay-as-you-go billing. Check the current licensing guidance before you design. This chapter quotes none. |
| Label taxonomy | **Four or five labels, not twenty**: Public, General, Confidential, Highly Confidential, plus a sub-label for learner personal data if the insurer requires it. Publish them to everyone, and set a **default label** for new documents. |
| Label protection | Encryption only on the top label or labels. Test with partners before you encrypt anything they must open. |
| DLP | Policies start in **simulation (test) mode**, then policy tips, then block. Cover email, SharePoint and OneDrive, Teams and endpoints as licensed. Use sensitive information types for UK identifiers and payment card numbers. |
| DSPM for AI | Turned on with its recommended policies, so you can see AI interactions with sensitive data. Review the reports monthly with the data protection officer. |
| Audit | Confirm auditing is on and check the retention your licence gives you. Export the logs you need for longer to your own storage or Sentinel. |
| Admin roles | Purview role groups assigned through PIM. Separate the people who write DLP policies from the people who investigate alerts. |
| Privacy | Insider risk and communication monitoring need a legal basis and works council or HR sign-off in some countries. Pseudonymise user names in alerts where the product allows it. |
| Governance exit | **Inventory every Purview account**, its scans, glossary, domains, data products and lineage. Export what you want to keep. Rebuild it in the OneLake catalog, or in Unity Catalog for Databricks. Decommission well before **12 November 2027**. |
| Existing accounts meanwhile | Keep private endpoints and managed identities on existing accounts until decommissioning. Lock them against deletion until the export is verified. |
| Cost traps | Existing Data Map capacity and scanning keep billing until you delete the account. Scans of sources you no longer care about. DLP and DSPM features enabled on licences you haven't checked. |

> **Watch out!** People will tell you "Purview is retiring." It isn't. Purview's **data governance** is retiring. If someone turns off sensitivity labels or DLP because of that headline, the insurer's questionnaire answer about protecting personal data becomes false overnight. Always say which half you mean.

#### Reference architecture

What HorizonCloud keeps in Purview, and what moves to the OneLake catalog:

```mermaid
flowchart LR
  subgraph sources["Where the data lives"]
    m365["Microsoft 365<br/>mail, Teams, SharePoint"]
    fab["Microsoft Fabric<br/>Horizon Insights lakehouse"]
    sql["Azure SQL Database<br/>Shop and Learn"]
  end
  subgraph stays["Purview, staying"]
    mip["Information Protection<br/>sensitivity labels"]
    dlp["Data Loss Prevention"]
    dspm["DSPM for AI"]
    aud["Audit"]
  end
  subgraph moves["Data governance, retiring 12 Nov 2027"]
    uc["Unified Catalog and Data Map"]
  end
  olc["Fabric OneLake catalog<br/>domains, endorsement"]
  m365 --> mip
  fab --> mip
  mip --> dlp
  m365 --> dspm
  dlp --> aud
  sql -->|"mirroring"| fab
  uc -.->|"migrate glossary and domains"| olc
  fab --> olc
```

Manasi's exit plan for the governance work she started in month 4. The real end-of-support date is fixed, and the rest are HorizonCloud's own target dates.

```mermaid
gantt
  title Horizon Insights exit from Purview data governance
  dateFormat YYYY-MM-DD
  section Discover
  Inventory accounts and scans          :a1, 2026-12-01, 30d
  Export glossary and domain notes      :a2, after a1, 30d
  section Rebuild
  Fabric domains and endorsement        :b1, 2027-02-01, 90d
  Lineage from Fabric and pipelines     :b2, 2027-03-01, 90d
  section Cut over
  Parallel run and sign-off             :c1, 2027-06-01, 60d
  Delete Purview governance account     :c2, 2027-09-01, 30d
  section Deadline
  End of support                        :milestone, m1, 2027-11-12, 0d
```

#### Worked example: the roster that tried to leave

The insurer's HR team sends Horizon Learn a roster of 600 employees, and by mistake it includes National Insurance numbers. A support agent forwards it to the encoding agency to set up course groups. Here's what the DLP rule below does at each stage of its rollout:

| Stage | Policy mode | What the support agent sees | What the security team sees |
|---|---|---|---|
| Weeks 1 to 2 | Simulation | Nothing; the email is sent | A match in the simulation report: 600 NINOs, external recipient |
| Weeks 3 to 4 | Policy tips | A banner before sending: "This contains UK National Insurance numbers" | Matches, plus whether the agent overrode the tip and why |
| Week 5 onwards | Block | The send is blocked, with a link to the data handling page | An alert, routed to the security mailbox |

In simulation, this exact email went out, and that's why simulation comes first: it showed the rule was real, not noisy. Sanika asked the agency to delete the roster, recorded the incident, and moved the rule on to policy tips the next week. The fix for the underlying problem was upstream: the insurer now sends rosters without NI numbers, because Learn never needed them.

#### Configure it

Sensitivity labels and DLP policies are tenant-level Microsoft 365 objects, not Azure resources, so there is no `az` command or Bicep resource for them. You manage them in the Purview portal, or as code through **Security & Compliance PowerShell**. The cmdlets below are long-standing, but parameter details change, so treat this as shape only and check the current cmdlet reference.

```powershell
Connect-IPPSSession -UserPrincipalName security-admin@horizoncloud.example

# A small label taxonomy
New-Label -Name "HC-General" -DisplayName "General" -Tooltip "Internal business data"
New-Label -Name "HC-Confidential" -DisplayName "Confidential" -Tooltip "Customer or learner personal data"
New-Label -Name "HC-HighlyConfidential" -DisplayName "Highly Confidential" -Tooltip "Bulk personal data, keys, contracts"

New-LabelPolicy -Name "HC default labels" `
  -Labels "HC-General","HC-Confidential","HC-HighlyConfidential" `
  -ExchangeLocation All

# DLP: detect bulk UK National Insurance numbers, in simulation first
New-DlpCompliancePolicy -Name "HC learner personal data" `
  -ExchangeLocation All -SharePointLocation All -OneDriveLocation All -TeamsLocation All `
  -Mode TestWithoutNotifications

New-DlpComplianceRule -Name "Bulk NINO leaving the company" -Policy "HC learner personal data" `
  -ContentContainsSensitiveInformation @{Name="U.K. National Insurance Number (NINO)"; minCount="10"} `
  -AccessScope NotInOrganization -BlockAccess $true
```

For the governance exit, the Azure side is inventory and protection of the existing accounts:

```bash
# Find every Purview account across subscriptions
az graph query -q "resources
  | where type =~ 'microsoft.purview/accounts'
  | project name, resourceGroup, location, subscriptionId" -o table

# Check one account's network exposure while it is in maintenance mode
az resource show -g rg-horizon-insights-prod-uks -n pview-horizon-insights-prod-uks \
  --resource-type Microsoft.Purview/accounts --query "properties.publicNetworkAccess"
```

A delete lock in Bicep stops anyone removing the account, and with it the metadata, before Manasi has verified the export. Remove the lock as the last step of decommissioning. Check the current API version for `Microsoft.Purview/accounts`.

```bicep
resource purview 'Microsoft.Purview/accounts@2021-12-01' existing = {
  name: 'pview-horizon-insights-prod-uks'
}

resource keepUntilExported 'Microsoft.Authorization/locks@2020-05-01' = {
  name: 'keep-until-governance-export-verified'
  scope: purview
  properties: {
    level: 'CanNotDelete'
    notes: 'Purview data governance retires 2027-11-12. Remove after export sign-off. Owner: Manasi Gore.'
  }
}
```

> **Try this yourself:** In a Microsoft 365 developer or trial tenant, create a DLP policy in simulation mode for credit card numbers. Email yourself a test card number from a published test set, then read the simulation results. You'll see what *would* have been blocked, and how noisy a rule is, before it touches anyone's work.

#### Field notes

> **War story:** In month 4, Manasi registered Horizon Insights' Azure SQL sources and the Fabric lakehouse in a new Purview account, and spent three weeks writing 120 glossary terms with the analysts. When the retirement banner appeared on 12 November 2026, the first reaction in the team channel was "so all that was wasted?". It wasn't. The glossary terms, owners and domain boundaries are the hard part of governance, and they move into Fabric domains and OneLake catalog descriptions. What retires is the tool, not the thinking. The real risk was the opposite one: someone suggested switching off "the Purview stuff" entirely, which would have taken HorizonCloud's sensitivity labels and DLP with it.

> **Interview tip:** *"Microsoft announced that Purview data governance is retiring. What exactly retires, when, and what stays?"* One line: Unified Catalog, Data Map, Workflows and classic governance were announced for retirement on 12 November 2026 with end of support on 12 November 2027 and no new governance accounts, moving to the Fabric OneLake catalog, while Purview's data security and compliance solutions such as sensitivity labels, classification and DLP are not affected.

> **Mini-challenge:** Manasi's analysts ask whether they can keep adding new Horizon Insights datasets to the Unified Catalog until November 2027, "since it's still supported". What do you advise?
>
> <details><summary>Answer</summary>
>
> No new work in it. It is still supported, but it's in maintenance mode with a fixed end date, so every new entry is rework you're scheduling for yourself. Register new datasets in Fabric domains and the OneLake catalog now, and treat the Purview catalogue as read-only history until its contents are exported and the account is deleted. The glossary thinking moves across; the tool doesn't. And don't let "Purview is retiring" touch labels or DLP, which stay.
>
> </details>

> 🔗 **Deep dive:** The governance migration for a data platform is worked through in [Purview data governance is retiring: what it means and where to move](#de-quality-governance/h-purview-data-governance-is-retiring-what-it-means-and-where-to-move), and as an interview scenario in [Q47 of the Data Engineering Tier 3 bank](#de-interview-tier3/h-q47-microsoft-announced-on-2026-11-12-that-purview-s-data-governance-features-unified-catalog-data-map-are-retiring-with-end-of-support-on-2027-11-12-omniretail-uses-purview-for-scanning-glossary-and-adf-lineage-what-s-your-plan). DSPM for AI in an AI governance programme is in [DSPM for AI in Microsoft Purview](#llmops-governance/h-dspm-for-ai-in-microsoft-purview). Fabric and the OneLake catalog are covered in [Chapter 8](#azs-ai-data).

---

## Decision matrix for this chapter

Use this when someone asks "which service handles this?". Every row is one question from the insurer's questionnaire.

| Need | Service | Configure it as | Don't confuse it with |
|---|---|---|---|
| Staff and admin sign-in, MFA, device rules | **Microsoft Entra ID** | P1 or P2, Conditional Access baseline, phishing-resistant MFA for admins, break-glass accounts | External ID, which is for customers |
| Time-bound admin rights | **Entra ID PIM** | Eligible, not active. Approval and a short maximum duration. | Standing Owner "just in case" |
| Customer and learner sign-up and sign-in | **Entra External ID** (external tenant) | Separate production tenant, minimal attributes, MFA, a custom domain through Front Door | Azure AD B2C, which is closed to new customers since 1 May 2025 |
| Partner staff access | **B2B collaboration** in the workforce tenant | Access packages with expiry, quarterly reviews | Local accounts in the external tenant |
| App-to-Azure authentication | **Managed identity** | User-assigned per app per environment, data-plane roles, local auth off | Connection strings in Key Vault |
| Pipeline and pod authentication | **Workload identity federation** | Federated credential on a user-assigned identity, exact subject | Client secrets in pipeline variables |
| Third-party API keys and certificates | **Key Vault Standard** | RBAC set explicitly, purge protection, Private Endpoint, API 2026-02-01 or later | App Configuration, which is for settings |
| HSM-backed customer-managed keys | **Key Vault Premium** | As above, with HSM keys | Managed HSM by default |
| Single-tenant HSM, own security domain | **Managed HSM** | Security domain quorum held by named people, tested recovery | Key Vault Premium |
| Posture score and recommendations | **Defender for Cloud**, Foundational CSPM | On everywhere, owner and target for the score | Azure Policy, which enforces |
| Attack paths, CIEM, deeper posture | **Defender CSPM** | Production subscriptions | Entra Permissions Management, retired 1 November 2025 |
| Threat detection on workloads | **Defender workload plans** | Plans by asset value. Malware scanning on uploads. Alerts exported. | Sentinel, which is the SIEM |
| Preventing bad configuration | **Azure Policy** | Initiatives at management groups, audit then deny, remediation identity | RBAC, which is about who |
| Protecting the hub from deletion | **Deployment Stacks** deny settings | `denyWriteAndDelete`, pipeline identity excluded | Blueprints, whose API goes off on 31 January 2027 |
| Labelling and protecting personal data | **Purview Information Protection and DLP** | Small label set, default label, DLP in simulation first | Purview data governance |
| Sensitive data in AI tools | **Purview DSPM for AI** | Recommended policies, monthly review | "Purview AI Hub", the old name |
| Data catalogue, glossary, lineage | **Fabric OneLake catalog** (or Unity Catalog for Databricks) | Domains, endorsement, owners | Purview Unified Catalog, retiring 12 November 2027 |

> **Boundary check:** each row names the *first* control for a question, not the only one. The insurer's questions are answered by layers: Policy prevents, Defender detects, PIM limits who can override either, and logs prove all three happened. An answer that names one service per question will be read as a single point of failure.

The two axes that matter most when you explain this chapter on a whiteboard are **when** a control acts (before a change, or after it) and **what** it looks at (identities, or resources and data):

```mermaid
quadrantChart
  title Where each control acts
  x-axis Acts after the fact --> Acts before the change
  y-axis About resources and data --> About identities
  quadrant-1 Preventive identity controls
  quadrant-2 Detective identity controls
  quadrant-3 Detective resource and data controls
  quadrant-4 Preventive resource and data controls
  Conditional Access: [0.88, 0.9]
  PIM: [0.78, 0.8]
  Managed identity: [0.7, 0.68]
  ID Protection reports: [0.25, 0.85]
  Defender CSPM: [0.2, 0.3]
  Defender workload alerts: [0.12, 0.2]
  Purview audit: [0.3, 0.12]
  Azure Policy deny: [0.85, 0.25]
  Purview DLP: [0.65, 0.15]
  Key Vault purge protection: [0.75, 0.38]
```

> **Mini-challenge:** The insurer asks: "How do you prevent insecure resources from being deployed?" A junior engineer drafts: "We use Microsoft Defender for Cloud with a secure score of 78%." Why is that the wrong answer to this question, and what's the right one?
>
> <details><summary>Answer</summary>
>
> Defender for Cloud **detects** insecure configuration after it exists. It doesn't prevent it. The question asks about prevention, which is **Azure Policy** with `deny` assignments at the landing zone management groups (public network access, Key Vault RBAC, allowed locations, minimum TLS), rolled out through audit first, plus RBAC and PIM so only pipelines deploy to production. Mention Defender as the detective control that catches anything Policy doesn't cover, and give the score as evidence of posture, not of prevention.
>
> </details>

### Production checklist

A summary to paste into HorizonCloud's security standard. Each line is owned by the person in brackets.

**Identity (Sanika)**

- Two break-glass accounts, FIDO2-protected, excluded from Conditional Access, with an alert on every use.
- Conditional Access baseline enforced after report-only testing: MFA for all, legacy authentication blocked, phishing-resistant MFA for admins.
- No standing Owner, User Access Administrator or Global Administrator. Everything goes through PIM.
- User consent restricted, with the admin consent workflow on.
- No client secrets on app registrations. At least two owners on each.
- Sign-in and audit logs in Log Analytics.

**Customers (Kaustubh)**

- External ID production tenant separate from dev and test.
- Minimal sign-up attributes, MFA on, self-service delete, logs retained.
- The home-grown password table migrated, then its hashes deleted 90 days after cut-over.

**Workloads and secrets (Rasika)**

- One user-assigned managed identity per app per environment, created by IaC.
- Local auth off on Storage, Service Bus, Event Hubs, Cosmos DB and Azure SQL.
- Pipelines deploy through federated credentials bound to GitHub environments.
- One Key Vault per app per environment per region, with RBAC set explicitly, purge protection on, public access off and a Private Endpoint.
- Every Key Vault template on API **2026-02-01** or later, and pipelines on Azure CLI 2.90+, well before **27 February 2027**.
- Secrets have expiry dates and rotation through near-expiry events.

**Posture and guardrails (Sanika and Rasika)**

- Defender plans enabled by Policy at the management groups. Defender CSPM on production. Workload plans by asset value.
- Security contacts set explicitly. Alerts exported to the central workspace and Sentinel.
- Policy initiatives at the management groups, audit first, then deny, with remediation identities and expiring exemptions.
- Blueprint locks replaced by Deployment Stack deny settings before **31 January 2027**.

**Data (Manasi)**

- Sensitivity labels published with a default. DLP for learner and payment data, moved from simulation to enforcement.
- DSPM for AI reviewed monthly.
- Purview governance inventory, export and rebuild in the OneLake catalog, with the account deleted before **12 November 2027**.

**Cost (Jeevan)**

- Every paid plan priced against the current inventory before it is switched on.
- Defender plans off or reduced in sandboxes.
- Malware scanning capped.
- Purview Data Map billing stopped at decommissioning.

```mermaid
mindmap
  root((HorizonCloud security standard))
    Identity
      Entra ID with PIM
      Conditional Access baseline
      Break-glass accounts
    Customers
      External ID tenant
      Minimal attributes
      Self-service delete
    Workloads
      User-assigned identities
      Federated pipelines
      Local auth off
    Secrets
      Key Vault per app
      RBAC and purge protection
      API 2026-02-01
    Posture
      Defender CSPM
      Workload plans by value
      Alerts to Sentinel
    Guardrails
      Policy at management groups
      Audit then deny
      Stacks replace Blueprints
    Data
      Labels and DLP
      DSPM for AI
      Exit Purview governance
```

Three weeks after the questionnaire arrived, HorizonCloud sent back its answers. A dozen were marked "in progress, with a date" rather than "done". The insurer's security lead said that was the most credible set of answers they had seen from a start-up, because every gap had an owner and a deadline. Horizon Learn's pilot started in month 7.

## Check your understanding

1. A new consumer app in 2026 needs customer sign-up on Microsoft's platform. Azure AD B2C or Entra External ID, and why?

<details><summary>Answer</summary>

Entra External ID in an external tenant. B2C has been closed to new customers since 1 May 2025, and existing tenants get support but no new features until at least May 2030.

</details>

2. On 27 February 2027, which breaks: apps that read secrets, or the pipeline that deploys vaults with `Microsoft.KeyVault/vaults@2023-07-01`?

<details><summary>Answer</summary>

The pipeline. Control-plane API versions before 2026-02-01 retire that day. The data plane is unaffected, so apps reading secrets carry on.

</details>

3. An app's managed identity has Contributor on a Storage account. Can it read blobs with Entra auth?

<details><summary>Answer</summary>

No. Contributor is a control-plane role. Reading blobs needs a data-plane role such as Storage Blob Data Reader, ideally on one container.

</details>

4. Defender raises a high-severity alert and nobody hears about it. Which two settings would have fixed that?

<details><summary>Answer</summary>

Explicit security contacts (a shared mailbox and on-call, not "subscription owners") and continuous export of alerts to the security workspace and Sentinel.

</details>

5. Why does a new `deny` policy start life in audit, and what's the last step before switching it on?

<details><summary>Answer</summary>

So you can see what it would block and fix it first. The last step is to announce the switch, with a how-to page linked from the assignment, then change one parameter.

</details>

6. Someone says "Purview is retiring". What exactly retires, and what stays?

<details><summary>Answer</summary>

Purview data governance retires: Unified Catalog, Data Map, Workflows and classic governance, with end of support on 12 November 2027. Sensitivity labels, classification, DLP, audit and DSPM for AI stay.

</details>

## Key takeaways

- **Separate the doors.** Staff and partners use the Entra ID workforce tenant. Customers use an Entra External ID external tenant. Azure AD B2C has been closed to new customers since **1 May 2025**, and existing tenants are supported until at least **May 2030** with no new features.
- **Remove secrets before you protect them.** Managed identities and workload identity federation eliminate most credentials. Turn off local auth, or the old door stays open. Prefer **user-assigned identities** for anything built by IaC.
- **Key Vault is for what's left.** New vaults default to **RBAC** from API **2026-02-01**, but set it explicitly anyway. Every older control-plane API version retires on **27 February 2027**, and the data plane is unaffected. Purge protection is the control that keeps a deleted vault from taking your encrypted data with it.
- **Managed HSM is a choice with duties.** Use it only for a documented single-tenancy or key-custody requirement, and treat the security domain quorum as seriously as the keys themselves.
- **Defender detects; Policy prevents.** Foundational CSPM is free and belongs everywhere. Paid plans go where the assets are valuable. Route the alerts explicitly. Quote no Defender prices without checking the current page.
- **Roll out policy slowly and boringly.** Audit, publish, fix, then deny. Blueprints' API goes off on **31 January 2027**, so move locks to Deployment Stack deny settings now.
- **Say which half of Purview you mean.** Data governance (Unified Catalog, Data Map) was announced for retirement on **12 November 2026**, with end of support on **12 November 2027**, and moves to the **Fabric OneLake catalog**. Information protection, DLP and compliance stay. DSPM for AI is the GA name of the old "AI Hub".
- **Every retirement date needs an owner.** Half of this chapter's work came from dates, not features.

Next, [Chapter 7](#azs-observability-devops) covers the observability, DevOps and developer platform services that carry these logs and alerts. The interview banks start at [Tier 1](#azs-interview-tier1), and the master lookup is in [the chooser](#azs-chooser).

## Sources

- Azure AD B2C FAQ, end of sale and support: https://learn.microsoft.com/azure/active-directory-b2c/faq
- Entra External ID for customers FAQ: https://learn.microsoft.com/en-us/entra/external-id/customers/faq-customers
- Continuous Access Evaluation: https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-continuous-access-evaluation
- Entra Permissions Management offboarding: https://learn.microsoft.com/en-us/entra/permissions-management/how-to-offboard-permissions-management
- Flexible federated identity credentials: https://learn.microsoft.com/entra/workload-id/workload-identities-flexible-federated-identity-credentials
- Managed identity as a federated credential, GA: https://devblogs.microsoft.com/identity/access-cloud-resources-across-tenants-without-secrets-ga/
- Azure Instance Metadata Service: https://learn.microsoft.com/azure/virtual-machines/instance-metadata-service
- AKS Workload ID migration from pod identity: https://learn.microsoft.com/azure/aks/workload-identity-migrate-from-pod-identity
- Key Vault access control default change: https://learn.microsoft.com/azure/key-vault/general/access-control-default
- Managed HSM firmware and FIPS 140-3: https://learn.microsoft.com/azure/key-vault/managed-hsm/firmware-update
- Secrets Store CSI driver on AKS: https://learn.microsoft.com/azure/aks/csi-secrets-store-driver
- Defender for Cloud pricing and plans: https://azure.microsoft.com/pricing/details/defender-for-cloud/
- Azure Policy effects: https://learn.microsoft.com/en-us/azure/governance/policy/concepts/effect-basics
- Blueprints retirement FAQ: https://learn.microsoft.com/en-us/azure/governance/blueprints/blueprint-retirement-faq
- Deployment Stacks: https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/deployment-stacks
- Azure Landing Zones, what's new: https://azure.github.io/Azure-Landing-Zones/whats-new/
- Partner Center announcements, November 2026 (Purview data governance retirement): https://learn.microsoft.com/en-us/partner-center/announcements/2026-november
- Purview Unified Catalog (retirement banner): https://learn.microsoft.com/en-us/purview/unified-catalog
- Microsoft Security blog, data governance strategy: https://techcommunity.microsoft.com/blog/microsoft-security-blog/a-next-step-in-the-evolution-of-the-microsoft-data-governance-strategy/4572227
- OneLake catalog, Govern: https://learn.microsoft.com/en-us/fabric/governance/onelake-catalog-govern
- Purview portals: https://learn.microsoft.com/en-us/purview/purview-portal
- What's new in Microsoft Purview (DSPM for AI naming): https://learn.microsoft.com/purview/whats-new
- Microsoft Fabric overview: https://learn.microsoft.com/en-us/fabric/fundamentals/microsoft-fabric-overview
