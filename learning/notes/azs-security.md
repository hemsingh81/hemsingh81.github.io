---
title: Chapter 6 · Identity, secrets, security posture and governance
track: Azure Services Field Guide
date: 2026-12-02
summary: Horizon Learn's first large business buyer sends a 140-question security questionnaire. HorizonCloud then chooses and sets up its identity, secrets, security checking and governance services. It covers Microsoft Entra ID, Entra External ID and the end of sale of Azure AD B2C, managed identities (system-assigned and user-assigned) with workload identity federation, Azure Key Vault with RBAC by default from API 2026-02-01 and the retirement of old control-plane APIs, Managed HSM, Defender for Cloud plans, Azure Policy, and Microsoft Purview after its data governance features retire.
---

A customer sends you a form with 140 rows. One column has the name "Evidence". It doesn't want a promise, it wants proof. After this chapter you can control who gets in, protect the few secrets that must exist, and stop unsafe changes. And you can show how you know it, row by row.

## Learning objectives

After reading this page, you'll be able to:

- Choose the right Entra product for staff and for customers.
- Replace passwords and keys with managed identities.
- Set up Key Vault safely.
- Explain the difference between detecting problems and preventing them.

## In short

Seven services answer four questions about your Azure estate (everything you run in Azure). Auditors and customers ask these questions politely. Attackers don't ask, they try.

1. **Who are you?** This is identity for people. **Microsoft Entra ID** handles your staff, admins and partners. **Microsoft Entra External ID** handles your customers. The older customer service, Azure AD B2C, has not accepted new customers since **1 May 2025**.
2. **What runs as whom?** This is identity for workloads (your apps and jobs). **Managed identities** give every app, function and pipeline an identity. There is no secret that can leak. **Workload identity federation** (trust between identity systems, without a password) gives the same to GitHub Actions, Kubernetes pods and other clouds.
3. **Which secrets still have to exist, and where do you keep them?** **Azure Key Vault** (a safe store for secrets and keys). From control-plane API (the management API) **2026-02-01**, new vaults use **Azure RBAC** (role-based access control) by default. Preview versions of this API retire from **28 February 2027**. For the older stable versions Microsoft put the date off. **Managed HSM** is for when a regulator or customer wants keys in hardware that you control. You do not share it with other customers.
4. **Is everything set up safely, and do you know where the sensitive data is?**
   - **Microsoft Defender for Cloud** measures posture (how safe your setup is) and protects workloads.
   - **Azure Policy** applies the rules before a bad resource is created.
   - **Microsoft Purview** labels, protects and audits sensitive data. Its **data governance** half (Unified Catalog and Data Map) is **retiring**. Microsoft announced this on **12 November 2026**. End of support is **12 November 2027**. Data governance moves to the **Fabric OneLake catalog**. Purview's information protection, DLP (data loss prevention) and compliance solutions stay.

Each service has the same six parts. They are: what it is, when to use it, and a production checklist. Then come a reference design, setup with `az` CLI and Bicep, and field notes.

This chapter is wide, not deep. The protocol details are in the Security and Identity track. Governance as code is in the Azure Infrastructure track. Every section links to them.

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

## Words you need

| Word | Simple meaning |
|---|---|
| Identity | The account that says who a person or app is |
| Tenant | Your company's own private space in Entra ID |
| Token | A short-lived digital pass that proves who you are |
| MFA | Sign-in with two or more proofs |
| Phishing-resistant | A fake website cannot steal it |
| Conditional Access | Rules that decide if a sign-in is allowed |
| RBAC | Access given through roles |
| Managed identity | An identity that Azure looks after, with no password |
| Secret | A password or key that must stay hidden |
| Control plane | Managing a resource (create, change, delete) |
| Data plane | Using what is inside a resource |
| Posture | How safely your cloud is set up |
| Break-glass account | A spare admin account for emergencies only |
| Purge protection | Nobody can delete a deleted item forever before its wait ends |

## The business problem

Tuesday, 08:50. Sunita forwards an email. The subject says "Vendor security assessment: please complete within 15 working days".

The attachment is a spreadsheet with 140 rows and a column called **Evidence** (proof). Her note on top says only: "This is the pilot. Can we answer it honestly?" Nobody in the Manchester office is sure.

"We can write 'yes' in most of the rows," says Vikram.

Shweta scrolls to the right. "And in the next column, they ask how we know."

That's where this chapter starts.

It is month 6. Horizon Learn is HorizonCloud's video learning product. It has just won its first large business pilot (a trial). A large UK insurer wants 8,000 employees to take compliance training (required rule training) on the platform.

The pilot is worth about £180,000 a year (illustrative). Sunita, the founder and CEO, has already told the board.

Then the buyer's security team sends a list of 140 questions. Here are a few:

- *Do your staff sign in with phishing-resistant MFA, and is admin access limited in time?*
- *How do your learners and customers sign in, and can you delete a learner's account on request?*
- *Are any passwords or keys stored in application code or configuration?*
- *Where are encryption keys kept, who can delete them, and can you undo a deletion?*
- *What is your current cloud security posture score, and who gets threat alerts?*
- *How do you stop unsafe resources from being deployed?*
- *How do you classify and protect personal data, including data used with AI tools?*

Vikram, the CTO, forwards it to you with one line. It says: "Tell me which services we use for each of these, how we set them up, and by when."

Shweta, the security engineer, spends two days checking what exists today. Her findings are normal for a six-month-old start-up. This is what happens when people move fast before there are standards.

1. **Staff sign-in.** Everyone uses Entra ID with MFA, but with phone push messages and SMS. Four people have permanent Owner (full control) on the production subscriptions. There is no break-glass (emergency) account.
2. **Customer sign-in.** Horizon Shop customers sign in with usernames and passwords. These sit in a table that the team built itself in Azure SQL. Amit built it in month 2. He followed an old Azure AD B2C tutorial and found that he could not create a new B2C tenant. So he wrote his own, to avoid delaying the launch. His code is careful (it uses Argon2id, a strong password hashing method). But the company now has to handle password resets, lockouts and data breaches for 40,000 shoppers.
3. **Secrets.** The Horizon Learn video-processing Function reads a Storage account key from an app setting. Three other apps have connection strings in their configuration.
4. **Key Vault.** There is one vault, `kv-hzn-shared-prod-uks`. It was created from a 2023 Bicep sample. It uses access policies (the old permission method). Purge protection is off. The template uses a fixed, old control-plane API version from 2023.
5. **Posture.** Defender for Cloud is on its free tier. Nobody has looked at the secure score. Nobody receives its alerts.
6. **Guardrails** (safety rules). No Azure Policy is assigned except the default ones. One Storage account lets anyone read blobs without signing in.
7. **Data.** Nisha, the data and AI lead, had started to list the Horizon Insights data in the Purview Unified Catalog in month 4. On 12 November 2026 a retirement warning appeared at the top of the portal.

This is not one person's fault. HorizonCloud never wrote down a rule. So each engineer picked the first thing that worked in the portal. In this chapter, your job is to give each finding three things: a service choice, a setup standard and a date.

Ritu, the cloud platform lead, owns the landing zone (the standard, prepared Azure setup). So she will own most of the standards. Ashok, the FinOps (cloud cost) analyst, wants to know which things cost money before anyone turns them on.

Here is the plan you give Vikram. It has real product dates, with HorizonCloud's own deadlines planned around them.

```mermaid
timeline
  title Dates that shape HorizonCloud's security plan
  2025 : Azure AD B2C end of sale for new customers on 1 May
       : Entra Permissions Management retired on 1 November
  2026 : Key Vault API 2026-02-01 makes RBAC the default
       : Purview data governance retirement announced 12 November
       : Blueprints assignments frozen from 31 December
  2027 : Blueprints API off on 31 January
       : Key Vault preview control-plane APIs retire from 28 February
       : Purview Unified Catalog and Data Map end of support 12 November
  2030 : Azure AD B2C supported until at least May
```

> **Aha!** Many of these dates are retirements, not launches. In 2026, half of a principal architect's security work is tracking what is going away. Put every retirement date into a shared calendar with an owner. Do not rely on someone's memory.

---

### Microsoft Entra ID

#### What it is and the problem it solves

**In plain English:** Entra ID is the company's list of people, plus the system that checks them at the door. It signs staff in and decides what extra proof to ask for. It gives out short-lived passes. Every app, and Azure itself, trusts these passes.

**Microsoft Entra ID** (the old name is Azure Active Directory) is Microsoft's cloud identity service and directory (a list of users and things). It holds your staff, groups, devices, apps and service principals (identities for apps).

It signs people in and applies your sign-in rules. It issues tokens that every Microsoft cloud service and your own apps trust.

**An everyday comparison:** think of the reception desk and badge office of an office building:

- The **tenant** is the building. Every Azure subscription trusts exactly one tenant. The role assignments for your resources are checked there.
- **Users and groups** are the list of staff.
- **Conditional Access** is the guard at the door. It checks more than the badge. It checks who you are, your device, your location, how risky the sign-in looks, and what you want to open.
- **Tokens** are visitor passes. Every room (every app and API) checks the pass before it lets you in.
- **Privileged Identity Management (PIM)** is the key cabinet. You sign out the master key for one hour, with a reason. It returns automatically.

But a building badge works until someone takes it back. Entra's tokens expire on their own. With CAE (Continuous Access Evaluation, live re-checking), a disabled account loses access within minutes. For example, somebody leaves the company at noon. Nobody has to collect a badge at the door. You disable the account.

Without Entra ID, each app keeps its own password list. People who leave the company keep access somewhere. MFA is used in some places and not others. Nobody can answer "who can reach production?" in one place. Entra ID solves this.

#### When to use it and when not

Use Entra ID for:

- **every staff member and every admin**, in one workforce tenant (the tenant for staff);
- **internal apps and APIs** that staff use, through app registrations (records that tell Entra about an app);
- **partners and contractors** who already have their own Entra ID or Microsoft account. Invite them as guests into your workforce tenant with **B2B collaboration**;
- **Azure RBAC**, because Azure resources only trust the tenant that owns the subscription.

Don't use it for:

- **Consumer customers.** Shoppers and learners who sign up themselves belong in a separate **external tenant** with Entra External ID (next section). If you put thousands of customers in the workforce tenant, they appear in staff search boxes and admin views. Every Conditional Access policy also becomes harder to understand.
- **Detailed business permissions.** App roles and groups answer broad questions, such as "is this person a course author?". They cannot answer "may this author edit *this* course?". Your application must check that.
- **Old LDAP or Kerberos apps** (older sign-in protocols), unless you add Microsoft Entra Domain Services (managed AD DS) or keep a domain controller. Entra ID itself uses OpenID Connect, OAuth 2.0 and SAML, not LDAP.

**Compared with related services:** Active Directory Domain Services on your own servers is the old building. Entra Connect or Cloud Sync is the corridor between the old and new buildings. Entra External ID is the separate customer entrance.

Entra ID Governance adds access reviews and joiner and leaver workflows. Check the current licensing to see what it includes.

> **Know the limit:** Entra ID proves who someone is and issues tokens. It does not decide what they may do inside your app. Conditional Access runs at sign-in and token refresh, not on every API call. So a stolen token stays valid until it expires. The exception: a resource that supports CAE sees a critical event first.

**Special cases:**

- **New policies forget the break-glass accounts.** A policy made from an "all users" template includes them unless you exclude them. Put both accounts in one exclusion group. Every policy must use that group. Send an alert when a policy does not exclude it.
- **Report-only mode is not always invisible.** (Report-only means the policy logs results but blocks nothing.) The policy may check device compliance. Then users on some platforms may still be asked to pick a device certificate. Warn the pilot group before you start.
- **"All users" does not include workloads.** Service principals and managed identities are not users. So user policies never apply to them. Conditional Access for workload identities is a separate feature with its own licence.
- **PIM activation is not instant everywhere.** A newly activated role can take a few minutes to work. Write this delay in the incident runbook (the step-by-step guide). Then nobody activates twice and thinks PIM is broken.

#### Production configuration checklist

| Area | Dev/test | Production standard |
|---|---|---|
| Licence | Free is enough for a test tenant | **P1** for Conditional Access for everyone. **P2** (or a bundle that includes it) for ID Protection risk policies and PIM. Check the current licensing guide, because bundles change. |
| Tenants | Use a separate dev tenant only to test tenant-wide settings | One workforce tenant. Customers go in an external tenant. |
| Break-glass | Not needed | **Two cloud-only emergency access accounts.** Exclude them from Conditional Access. Protect them with FIDO2 keys (physical security keys) in separate safes. Alert on every sign-in. |
| MFA | Required | Admins must use **phishing-resistant** methods (passkeys or FIDO2, Windows Hello for Business, certificate-based authentication). Enforce this with authentication strengths. Remove SMS for staff. |
| Conditional Access | Report-only first | Basic rules: require MFA for all users. Block legacy authentication (old sign-in methods). Require phishing-resistant MFA for admin roles and Azure management. Require a compliant or hybrid-joined device for admin portals. Add sign-in and user risk policies (P2). |
| Privileged access | — | **No permanent Owner, User Access Administrator or Global Administrator.** Use PIM eligible assignments (can be activated when needed), with approval, a reason and a maximum of a few hours. |
| App consent | — | Turn user consent off, or allow only verified publishers and low-risk permissions. Turn on the **admin consent workflow**. |
| App credentials | Secrets accepted for a short time | **No client secrets.** Use managed identities, federated credentials or certificates. Every app registration has at least two named owners. |
| Session | Defaults | Turn on **Continuous Access Evaluation** for clients that support it. CAE tokens can live up to **28 hours**. Critical events (user disabled, password reset, high user risk) reach services in up to **15 minutes**. IP-based rules apply instantly. |
| Logging | Portal only | Send sign-in, audit, provisioning and risk logs to **Log Analytics** with diagnostic settings. Set retention (how long you keep them) to match your audit needs. |
| HA (high availability) | — | Entra ID is a global service, so you do not set up zones. Your work is: break-glass accounts, testing every policy in report-only, and not putting every admin behind one device policy. |
| Cost traps | — | P2 licences for people who do not need them. More B2B guests than the free monthly active user limit (check the current pricing). Sending large volumes of sign-in logs to Log Analytics without a plan. |

> **Watch out!** Entra Permissions Management, the multicloud CIEM (cloud permission management) product, **retired on 1 November 2025**. End of sale was in April and May 2025. If an old design document or interview answer still suggests it, correct it. CIEM features are now in **Defender for Cloud**, covered later in this chapter.

#### Reference architecture

This is HorizonCloud's staff identity after the fix. Staff and admins sign in through Conditional Access. Admins activate roles through PIM. Every log goes to one workspace.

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

Conditional Access and CAE do their work during sign-in. These are the steps when an admin opens the Azure portal.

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

The first question asks: "Do your staff sign in with phishing-resistant MFA, and is admin access limited in time?" In month 6 the honest answer is no. Here is how Shweta makes it a yes, with proof, in two weeks. The counts are illustrative.

| Item | Month 6 finding | After the fix | Evidence for the insurer |
|---|---|---|---|
| Staff MFA | Push and SMS | Passkeys for everyone. An authentication strength requires phishing-resistant MFA for admin roles. | Conditional Access policy export |
| Standing Owner | 4 people, permanent | 0 permanent. 4 people can activate it through PIM, with a second person's approval, for 2 hours at most. | PIM activation report |
| Break-glass | None | 2 cloud-only accounts with FIDO2 keys, and an alert on every sign-in | Alert rule and a test sign-in record |
| Legacy authentication | Unknown | Blocked | Sign-in log query that shows zero legacy sign-ins |

"So I'm not an owner any more?" asks Vikram.

"You can be one for two hours," says Shweta. "You write down why, and a second person says yes."

How you roll it out matters as much as the settings. Every policy ran in report-only for 7 days first. The "would have blocked" list showed three people who only had SMS set up. It also showed one forgotten mailbox that used basic SMTP authentication (old email sign-in) for a printer.

The team fixed all four before turning the rules on. So on switch-on day, nobody raised a helpdesk ticket.

#### Configure it

Most tenant settings are Microsoft Graph objects (items in Microsoft's main API), not Azure resources. The `az` CLI handles app registrations. `az rest` reaches the rest of Graph.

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

The role ID above is the built-in Global Administrator template. The authentication strength ID is the built-in phishing-resistant MFA strength. Both are well known, but check them in your tenant before you rely on them.

For infrastructure as code (setup written as files), the **Microsoft Graph Bicep extension** lets you declare app registrations next to the Azure resources that use them. This shows the shape only. Check the current extension version and resource API.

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

Send the tenant logs to Log Analytics. Tenant diagnostic settings are under the `microsoft.aadiam` provider. This shows the shape only, so check the current API version and category names.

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

> **Try this yourself:** In a test tenant, create one Conditional Access policy that requires MFA for all users. Set it to **report-only** mode. Sign in a few times. Then open the sign-in log and read the "Report-only" tab for each sign-in. You will see exactly who the policy *would* have blocked, before it blocks anyone.

#### Field notes

> **War story:** In month 3, a nightly job stopped on a Saturday. It sent Horizon Shop's orders to the warehouse partner. The app registration that called the partner's API used a client secret. Amit had created it in the first week, to expire after 60 days. Nobody owned the app registration, and nobody got a warning. The fix took ten minutes. Finding the cause took four hours.
>
> HorizonCloud now has a rule: new app registrations get no secrets at all. Two older ones still need a certificate. Each has two named owners and an alert 30 days before expiry.

You will also see these two failures:

- **The policy that locked everyone out.** Someone creates "Require compliant device: all users, all apps" and turns it straight *On*. They forget that admins sign in from unmanaged laptops during an incident. Always use report-only first. Always exclude the break-glass accounts.
- **The consent phish** (a trick to get permission). User consent was left open. So a user gives a harmful multi-tenant app `Mail.Read` (permission to read their email). Lock down consent before you need to.

> **Interview tip:** *"What's the difference between an app registration and an enterprise application?"* In one line: the app registration is the app's main definition in its home tenant. The enterprise application (the service principal) is the local copy of that app. There is one in each tenant that uses it. The local copy holds assignments, consent and sign-in policy.

> **Mini-challenge:** It is 02:10, during an incident. The platform on-call engineer's laptop stops working. She borrows a colleague's personal laptop to open the Azure portal. The admin Conditional Access policy requires a compliant device. What happens, and what is the right way out?
>
> <details><summary>Answer</summary>
>
> She is blocked. This means the policy works. Do not turn the policy off at 02:10. You prepare the right answers in advance. Keep a spare managed device for on-call, or a privileged access workstation (a locked-down admin computer), plus her own FIDO2 key.
>
> The break-glass accounts are for when no admin in the tenant can sign in. They are not for one broken laptop. Using one here would fire its alert and start a review. Afterwards, add "spare on-call device" to the incident runbook.
>
> </details>

> 🔗 **Deep dive:** [Entra ID, External ID and authorisation](#sec-entra-authz) covers tenants, consent, app roles and Conditional Access in detail. See especially [Conditional Access: the sign-in policy engine](#sec-entra-authz/h-conditional-access-the-sign-in-policy-engine) and [Continuous Access Evaluation](#sec-entra-authz/h-continuous-access-evaluation). How tokens work inside is in [Tokens under the hood](#sec-tokens). PIM in a Zero Trust design (never trust, always check) is in [Just-in-time access and PIM](#sec-zero-trust/h-just-in-time-access-and-pim).

---

### Microsoft Entra External ID

#### What it is and the problem it solves

**In plain English:** External ID is a ready-made front door for your customers. Microsoft runs sign-up, sign-in, password reset, MFA and account deletion. Your app gets a token that says who the customer is. It never sees a password.

**Microsoft Entra External ID** is Microsoft's customer identity and access management (CIAM) service. It lets people outside your company sign up and sign in to your apps, such as shoppers, learners and small business customers.

You can set it up in two ways:

- An **external tenant** is a separate tenant built for customers. It has self-service sign-up and sign-in pages with your brand. It offers social sign-in, email one-time passcodes, collecting user details and user flows (the sign-up steps). HorizonCloud's shoppers and learners go here. The external tenant setup is generally available (fully released).
- **B2B collaboration in a workforce tenant** invites partner staff into your normal tenant as guests. This is how HorizonCloud's video encoding agency gets into the content management system.

**An everyday comparison:** a department store. The staff entrance at the back (the workforce tenant) has badges, keycards and a security desk. The customer entrance at the front (the external tenant) is built for thousands of strangers.

They walk in, get a loyalty card in a minute and walk out. You would not use one door for both.

But a store's two doors lead into the same building. The two tenants are separate buildings. A staff account does not exist in the customer tenant. Conditional Access in one tenant has no effect in the other.

It solves the problem that Amit solved by hand. That means password storage, password reset, lockout, MFA, social sign-in, account deletion and breach response. These are hard to build and risky to own. External ID makes them Microsoft's job and gives your app standard OpenID Connect tokens.

"But my login works," says Amit.

"It does, and the code is careful," says Shweta. "But if that table gets out one night, who writes to 40,000 shoppers?"

**What happened to Azure AD B2C?** It was the older customer identity service. This is its status:

- **It stopped being sold to new customers on 1 May 2025.** A company that was not already a B2C customer cannot create a B2C tenant. Amit hit exactly this.
- **Existing B2C tenants are supported until at least May 2030**, but they get no new features.
- The replacement is **Entra External ID** with an external tenant.
- A Microsoft Q&A answer says the B2C P2 / ID Protection add-on stopped on 15 March 2026. No official page confirms this, so check the current B2C FAQ if it matters to you.

So in 2026, a new project has only one Microsoft choice for CIAM: External ID. An existing B2C customer has years left. They should plan a move when External ID has the features they use.

#### When to use it and when not

Use External ID when:

- members of the public or business customers **sign themselves up** to your app;
- you want **social sign-in**, email one-time passcodes or local accounts, without storing passwords yourself;
- you need your own **branding** for each app, and maybe your own domain on the sign-in page;
- you want to **call your own API during sign-up or when a token is issued**. For example, you check a learner's licence or add a claim (a fact inside the token). External ID calls these hooks *custom authentication extensions*. Check the current docs for which events are supported.

Don't use it when:

- the people are **staff**: use the workforce tenant;
- the people are **partner staff with their own Entra tenant**: B2B collaboration in your workforce tenant is simpler. Their own company controls their MFA and removes their access when they leave;
- you are an **existing B2C customer with many Identity Experience Framework custom policies** (complex custom sign-in rules). Stay on B2C until External ID can do what those policies do. Check Microsoft's current feature comparison and migration guide. Plan the move well before 2030;
- you need one identity platform across several clouds, with features External ID does not offer. Other CIAM products exist. Then you choose by features and contracts, not by Azure.

**Compared with related options:** the workforce tenant is for people you employ or hire on contract. The external tenant is for people you sell to. B2B is for people you work with who already have an identity somewhere else. For example, Amit is the first kind, a shopper is the second, and an engineer from the video encoding agency is the third.

> **Know the limit:** External ID removes password storage, not identity work. You still own the data you collect and the promise to delete it. You still own fraud at sign-up and the API that a custom extension calls. It also does not move users for you. Moving 40,000 shoppers is your project, with your switch-over plan.

**Special cases:**

- **Customers change their email address.** Email is something you sign in with. It is not the identity. Link every customer record to the token's object ID, which never changes. Never link by email.
- **A different issuer** (the service that created the token). External tenants issue tokens from their own `ciamlogin.com` address. An API that only trusts the workforce tenant's issuer rejects them. Read the issuer from the tenant's OpenID configuration document. Set up API Management to match it.
- **One person, two accounts.** A shopper signs up with email today and with a social account next month. They now have two identities. Decide your linking rule before launch. Check the current docs for account linking support.
- **Social providers that send no verified email.** An email claim does not prove that the person owns the email. Trust it only if the provider or an email one-time passcode verified it.

#### Production configuration checklist

| Area | Dev/test | Production standard |
|---|---|---|
| Tenants | One external tenant for dev and test | A **separate external tenant for production**. Test users and test apps never go in it. |
| Data location | Any | For UK and EU customers, choose the tenant's region when you create it. Check the current docs for where customer data is stored. You cannot move a tenant later. |
| Sign-in methods | Email and password | Email with password or email one-time passcode, plus the social providers your customers really use. Check the current list of supported identity providers. |
| MFA | Off | On for any account that can buy something or see personal data. Check which second factors you can use, and which cost extra, such as SMS. |
| Sign-up attributes | Anything | **Collect as little as possible.** Name and email for learners. Anything else needs a reason under UK GDPR (the UK data protection law). |
| Custom domain | No | A sign-in domain with your brand, for example `login.horizoncloud.example`, usually behind **Azure Front Door**. Check the current custom URL domain guide. |
| Apps | One test app | One app registration for each client app, with exact redirect URIs. Use the authorisation code flow with PKCE (a safer sign-in method). Never use the implicit flow. |
| Extensions | — | Custom authentication extensions call an API protected by Entra sign-in. Set a time limit for them. Decide what happens safely if they fail. |
| Account lifecycle | — | A **self-service delete** option and an admin delete option, both logged. This meets right-to-erasure requests (a person asks you to delete their data). |
| Logs | Portal | Send sign-in and audit logs to Log Analytics. Keep them as long as your fraud investigations need. |
| Bot and fraud defence | — | Limit request rates and protect sign-up against fraud. Check the current docs for the tools External ID supports. |
| Cost traps | — | You pay for **monthly active users** above a free amount, plus add-ons such as SMS. Check current pricing. A sign-up bot that creates thousands of accounts costs money and cleanup time. |

> **Watch out!** The external tenant is a real Entra tenant. It is tempting to give engineers permanent Global Administrator there "because it's only customers". The truth is the opposite. This tenant holds the personal data of every customer you have. Use PIM and phishing-resistant MFA for its admins, the same as in the workforce tenant.

#### Reference architecture

Shoppers and learners reach your branded sign-in page through Front Door. The external tenant issues tokens. The apps call their APIs through API Management, which checks the issuer.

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

Amit's 40,000 shoppers are in the home-grown table. Moving them is a separate project.

Can External ID check old password hashes at first sign-in ("just-in-time" password migration)? This depends on what your tenant supports today, so check the current docs. HorizonCloud planned the simpler path. Create all users in bulk without passwords. Then ask each shopper to set a new one using a one-time passcode.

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

An employee of the insurer starts her compliance course. These are all the steps for her identity. The timings are illustrative.

| Step | What happens | Who owns it |
|---|---|---|
| 1. Visit | She opens `learn.horizoncloud.example`. She is sent to `login.horizoncloud.example` through Front Door. | HorizonCloud: domain and Front Door |
| 2. Sign up | Email one-time passcode, then name and email. Nothing else is collected. | External ID user flow |
| 3. Licence check | A custom authentication extension calls the Learner API. It confirms she has one of the insurer's 8,000 seats and adds a `licence` claim. Time limit: 2 seconds. | HorizonCloud: the API and its timeout |
| 4. Token | The Learn app gets a token. It saves her progress under her object ID. | Learn app |
| 5. Nine months later | She uses the delete option in her Learn profile. The Learn API deletes her progress records by object ID. Then it deletes her account in the external tenant through Microsoft Graph. It logs both steps. | HorizonCloud: the data, the account deletion call and the log |

Questionnaires ask about step 5. Deleting the identity is one button. Deleting all the data linked to it is a process that you design, test and log.

#### Configure it

You create an external tenant in the Entra admin centre or the Azure portal. It also appears as an Azure resource, `Microsoft.AzureActiveDirectory/ciamDirectories`. But that resource type and its API version have been in preview (early release). So treat this as shape only and check the current API version.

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

After that, you do everything inside the external tenant through Microsoft Graph:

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

> **Mini-challenge:** HorizonCloud's encoding agency has 12 engineers who need the content management system. Someone suggests creating them as local accounts in the external tenant "so they're kept away from staff". What is wrong with that, and what should you do instead?
>
> <details><summary>Answer</summary>
>
> The agency engineers are not customers. Local accounts in the external tenant would make HorizonCloud responsible for their passwords, MFA and leaving. The agency could not switch off a leaver's access itself.
>
> Invite them as **B2B guests in the workforce tenant**. Their own company signs them in. You apply Conditional Access, an access package (a set of permissions) with an end date, and an access review every quarter.
>
> </details>

#### Field notes

> **War story:** The first Horizon Learn sign-up form asked for date of birth, job title, employer and phone number "because marketing might want them". The insurer's data protection officer saw it in the pilot review. She asked for the lawful basis (legal reason) for each field. There was none.
>
> HorizonCloud cut the form to name and email. Job title moved into the learner's profile as an optional field with a stated purpose. You must protect, export on request and delete every detail you collect at sign-up.

Two technical failures are common. One is a redirect URI mismatch after a domain change. The other is a custom authentication extension that times out under heavy load and blocks every sign-in. Give extensions their own scaling, and test what happens when they fail.

> **Interview tip:** *"A new consumer app in 2026 needs sign-up and sign-in on Microsoft's identity platform. Azure AD B2C or Entra External ID?"* In one line: Entra External ID in an external tenant. B2C has not accepted new customers since 1 May 2025. It gets support, but no new features, until at least May 2030.

> 🔗 **Deep dive:** [Workforce vs customers: Entra ID and Entra External ID](#sec-entra-authz/h-workforce-vs-customers-entra-id-and-entra-external-id) explains the split between staff and customers. There is a one-page comparison in the [Entra ID vs External ID quick table](#sec-cheatsheet/h-entra-id-vs-external-id-quick-table). A full B2C migration plan is in [Q44 of the Security Tier 3 interview bank](#sec-interview-tier3/h-q44-vaultpay-s-consumer-facing-sign-in-runs-on-azure-ad-b2c-plan-the-migration-to-entra-external-id).

---
### Managed identities and workload identity federation

#### What it is and the problem it solves

**In plain English:** a managed identity is a login that Azure gives to one of your resources. Azure keeps the credential (password or key) and changes it regularly. Your code just asks for a token. Federation does the same for things outside Azure. It trusts their own short-lived ID cards.

A **managed identity** is an identity in Entra ID that belongs to an Azure resource, not a person. Azure creates the credential, keeps it inside the platform and rotates it (replaces it regularly). It gives your code a token when your code asks. Your code never sees a password, key or certificate.

**An everyday comparison:** a company car with a built-in toll tag (a device that pays road fees). The driver never carries cash or a card for tolls. The tag is fixed to the car. The toll company bills the company account. If the car is scrapped, the tag goes with it.

A connection string in an app setting is the opposite. It is like cash in the car's glovebox. Anyone who opens the door can take it.

But a toll tag only pays tolls. A managed identity opens whatever its roles allow. So anything that can run code on that resource can use it, such as a hacked package or a debug console.

There are two kinds:

- **System-assigned.** It is created with the resource and deleted with it. You cannot share it. It is one identity, one resource, one lifetime. It suits a single app that manages its own access.
- **User-assigned.** It is a separate Azure resource (`Microsoft.ManagedIdentity/userAssignedIdentities`). You create it first and attach it to one or more resources. It stays when you delete and recreate those resources. You can give it roles **before** the app exists.
  - This solves an order problem in infrastructure as code. For example, a Storage account needs a customer-managed key (your own encryption key) from Key Vault when it is created.

How the app gets a token depends on where it runs.

- On a VM, it calls the Instance Metadata Service at `169.254.169.254`. The request must have the `Metadata: true` header and must not have `X-Forwarded-For`. This blocks SSRF attacks (tricking a server into calling addresses for the attacker).
- App Service, Functions and Container Apps offer a local identity address instead.

In both cases, the Azure Identity SDK hides the difference.

**Workload identity federation** is for workloads that are *not* Azure resources. Examples are a GitHub Actions job, a Kubernetes pod, a Terraform Cloud run or a workload in another cloud.

- Instead of a secret, you add a **federated identity credential (FIC)** to an app registration or a user-assigned managed identity.
- The FIC says: "trust a token from this issuer, with this subject and this audience." (The issuer created it. The subject is who it is about. The audience is who it is for.)
- The outside workload shows its own short-lived token. Entra swaps it for an Entra access token.
- Nothing long-lived is stored anywhere.

Some current facts to know:

- FICs work on **app registrations and user-assigned managed identities**, not on system-assigned ones.
- You can use **a managed identity as a federated credential** on an app registration. This has been **GA since 8 May 2025** (GA means generally available). It lets a workload in one tenant reach resources in another tenant without any secret.
- *Flexible* FICs allow pattern matching on claims for GitHub, GitLab and Terraform Cloud. Their status is not clear. An Entra blog listed them as GA, but the Learn page still says preview. Check the current docs before you depend on them.
- **AKS Workload ID** has been GA since April 2023. It replaces the old pod-managed identity, which is deprecated (being retired).

#### When to use it and when not

Use a managed identity when:

- **any compute hosted in Azure** (App Service, Functions, Container Apps, AKS, VMs, Logic Apps, Data Factory) calls a service that accepts Entra tokens. Examples are Storage, Key Vault, Azure SQL Database, Cosmos DB, Service Bus, Event Hubs, Foundry and Azure OpenAI, AI Search, App Configuration, or your own APIs;
- **Azure Policy** needs to fix resources with `deployIfNotExists` or `modify` (covered later in this chapter);
- a **resource needs to reach another resource while it is being created**, such as a Storage account that uses a customer-managed key. Use a user-assigned identity.

Use workload identity federation when:

- **CI/CD pipelines** (automatic build and release) deploy to Azure (GitHub Actions, Azure Pipelines service connections, GitLab);
- **Kubernetes pods** need to access Azure (AKS Workload ID);
- a workload runs **in another cloud or another tenant**.

Do not rely on them when:

- the target is an **outside API that only accepts its own API key**, such as the payment provider or the email service. The key still has to exist. The managed identity reads it from Key Vault (see the next section).
- the workload runs **on your own servers without an OIDC issuer** (a service that creates identity tokens). Azure Arc-enabled servers (your servers, managed from Azure) get a managed identity. This is often the cleanest answer. Otherwise, use a service principal with a certificate, never a secret.

**System-assigned or user-assigned?** Read the fourth row first. It's the one that surprises people:

| Question | System-assigned | User-assigned |
|---|---|---|
| Lifecycle | Deleted with the resource | Separate from the resource |
| Share across resources | No | Yes, inside one trust boundary |
| Grant roles before the app exists | No | Yes |
| Survives delete-and-recreate | No. You get a new principal (identity), and the old role assignments are left with no owner. | Yes |
| Federated credentials | No | Yes |
| Best for | Single resources, Policy assignments, quick improvements | Production groups of apps defined in IaC, CMK (customer-managed keys), AKS Workload ID, pipelines |

HorizonCloud's rule: **one user-assigned identity per app per environment**. The platform pipeline creates it before the app, with its role assignments in the same template. Suppose Horizon Shop and Horizon Learn shared one identity. Then a bug in one could read the other's data. So products never share identities.

> **Know the limit:** a managed identity removes the stored password. It does not reduce the damage a hacked app can do. Code on the resource can use every role the identity has. It only works with services that accept Entra tokens, and only for code on that resource. A developer's laptop needs its own identity.

**Special cases:**

- **Control plane is not data plane.** Contributor on a Storage account lets you change its settings. It does not let you read its blobs with Entra sign-in. To read them, you need Storage Blob Data Reader. Key Vault, Service Bus and Cosmos DB work the same way.
- **Several identities on one resource.** With more than one user-assigned identity, `DefaultAzureCredential` does not know which one to use. Set the client ID yourself, for example with `AZURE_CLIENT_ID`.
- **New role assignments take a few minutes.** If an app starts right after you assign the role, its first calls can fail. Create identities and roles before the app, as the user-assigned pattern does. Also retry at startup.
- **It works on my laptop.** On your laptop, `DefaultAzureCredential` uses the developer's own sign-in. This often has more rights than the app. Give developers the app's small set of roles in dev. Run a quick test with the real identity in staging.

#### Production configuration checklist

| Area | Standard |
|---|---|
| Kind | Use user-assigned for anything defined in IaC. System-assigned is fine for Policy assignments and single separate resources. |
| Granularity | One identity per app per environment. Never share across products or environments. |
| Roles | **Give data-plane roles at the smallest scope.** For example, Storage Blob Data Reader on one container, not Contributor on the account. Key Vault Secrets User on one vault. Service Bus Data Sender on one queue. |
| Local auth | **Turn off keys** wherever the service allows it: Storage shared key access, Service Bus and Event Hubs SAS (`disableLocalAuth`), Cosmos DB keys, and allow only Entra sign-in on Azure SQL. If not, the managed identity is just one more way in, and the key is still there. |
| Federation | Subjects must match exactly, for example `repo:horizoncloud/shop-api:environment:production`. Link production deployments to a GitHub **environment** with required reviewers, not to "any branch". |
| Token caching | The platform and the SDK cache (save and reuse) tokens. A role you remove may keep working until the saved token expires, which can be hours. Plan for this when you remove access. Check the current docs for how caching works on your host. |
| Monitoring | Send `ManagedIdentitySignInLogs` to Log Analytics. Alert on sign-ins from resources you do not expect. |
| Policy | Audit or block resources that still allow local auth, and app registrations that have client secrets |
| HA | Nothing to set up. Managed identities go where the resource goes. |
| Cost traps | Managed identities are free. The real cost is role assignments left behind and wide roles that nobody reviews. |

"Learn uses a managed identity now," says Amit. "So this row is green."

"And the old account key?" asks Shweta. "Does it still work?"

Amit tries it. It does.

> **Aha!** Picture a Storage account with a managed identity and shared key access still on. It is like a fingerprint lock on a door with a key under the mat. The audit question is never "do we use managed identity?". It is "**is there any other way in?**"

#### Reference architecture

Each app has its own user-assigned identity with narrow data-plane roles. The pipeline deploys with a federated credential. From year two, the Learn media pod on HorizonCloud's first AKS cluster uses Workload ID. (There was no AKS in year one.)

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

In the federated token swap for the pipeline, no step uses a secret:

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

Finding 3 said the video-processing Function reads a Storage account key from an app setting. To remove it safely, do these five steps in this order:

1. **Create the identity first.** The platform template creates a user-assigned identity for the Function.
2. **Give data-plane roles.** Storage Blob Data Contributor on the media container, and a queue data role for its trigger queue (the queue that starts the Function). The Functions host may need more roles for its own storage. Check the current docs for identity-based host connections.
3. **Switch the connection.** Replace the key setting with an identity-based connection. It names the account and the identity's client ID. This shows the shape only, so check the setting names for your Functions version.
4. **Look for anything still using the key.** For 48 hours, search `StorageBlobLogs` for requests whose `AuthenticationType` is the account key. HorizonCloud's search found one more: an old upload script on a contractor's laptop (illustrative).
5. **Rotate, then disable.** Change both account keys, so any leaked copy stops working. Then set `--allow-shared-key-access false`, as in step 6 below.

The order is the lesson. If you turn off shared key first, anything still using it breaks in production. If you rotate last, a leaked key keeps working the whole time.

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

Two details in that template matter. `principalType: 'ServicePrincipal'` prevents a timing error when the identity was created only seconds before. (The new identity may not yet be copied everywhere.) The `guid()` name means you can deploy again without creating a second assignment.

#### Field notes

> **War story:** In month 4, Amit deleted and recreated the Horizon Learn transcoding (video converting) Function App to change its hosting plan. It used a system-assigned identity. The new app got a new principal. The old identity's 14 role assignments stayed on Storage, Service Bus and Key Vault, shown as "Identity not found". The new app had none of them. So it failed on its first queue message.
>
> Nobody was careless. The portal makes delete-and-recreate look harmless. The fix was a user-assigned identity owned by the platform template. Now the team can rebuild the app any number of times without losing its access.

Another common failure is a wrong subject in a federated credential. It says `ref:refs/heads/main`, but the workflow runs in a GitHub environment. That changes the subject claim to `environment:production`. The error message shows the subject it received, so read it and do not guess.

> **Interview tip:** *"Twelve Container Apps each need to read their own secrets. System-assigned or user-assigned identities?"* In one line: user-assigned, one per app, created by IaC before the apps. Then each app's roles exist before its first start and stay after any redeploy.

> **Mini-challenge:** A developer says the Shop API reads its secrets fine on her laptop. In staging it fails with a 403 (access denied) from Key Vault. On her laptop she is signed in to the Azure CLI as herself, with Key Vault Secrets Officer on the dev vault. What is happening, and how do you stop this kind of surprise?
>
> <details><summary>Answer</summary>
>
> On her laptop, `DefaultAzureCredential` uses her own developer sign-in, with its wide dev rights. In staging it uses the app's managed identity. That identity has no Key Vault Secrets User role on the staging vault. Or the client ID was not set, so the wrong identity was picked.
>
> The fix has three parts. Put the role assignment in the same template as the identity. Set the client ID yourself. Add a quick pipeline test that reads one secret **as the app's identity** before users arrive.
>
> </details>

> 🔗 **Deep dive:** [Managed identities and Key Vault](#sec-managed-identity) explains how the token is fetched, cached and checked. See especially [System-assigned vs user-assigned](#sec-managed-identity/h-system-assigned-vs-user-assigned) and [Workload identity federation: trust a token from somewhere else](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else). The pipeline setup is in [A federated identity for the pipeline](#sec-devsecops/h-1-a-federated-identity-for-the-pipeline-no-client-secret). The AKS pod setup is in [AKS: Workload ID for a pod](#sec-managed-identity/h-7-aks-workload-id-for-a-pod).

---

### Azure Key Vault and Managed HSM

#### What it is and the problem it solves

**In plain English:** Key Vault is a locked cabinet for the few secrets, keys and certificates you cannot remove. Apps open it with their own identity. Every opening is logged. You can get deleted items back.

**Azure Key Vault** is a managed store for three kinds of sensitive items. Some must still exist even after you remove every secret you can:

- **Secrets:** text values such as outside API keys, webhook signing secrets, and passwords for systems that do not use Entra.
- **Keys:** RSA and EC keys used for encrypting, wrapping (encrypting another key) and signing. Keys protected by an HSM (hardware security module, a secure chip device) never leave the hardware in readable form. Your code sends data to the vault, and the vault does the work.
- **Certificates:** X.509 certificates. The vault manages their lifetime and renews them automatically from connected certificate authorities.

**An everyday comparison:** a bank's room of private lock boxes. Your app, known by its managed identity, can open only its own box. Every opening is logged.

If someone empties a box by mistake, the bank keeps the contents aside for weeks (soft delete). If you asked for it, the bank will not destroy anything early, even if the account owner asks (purge protection).

But a bank gives you what is in your box. For HSM-protected keys, Key Vault never does. Your app sends data in and gets the result back. The key never leaves.

There are four related products. Your first decision is which one to use:

| Product | What you get | Use it for |
|---|---|---|
| **Key Vault Standard** | Vault shared platform with other customers. Keys protected by software, plus secrets and certificates. | Most application secrets and certificates |
| **Key Vault Premium** | The same vault, plus **HSM-protected keys**. The HSMs are at **FIPS 140-3 Level 3** (a US security standard). | Customer-managed keys for Storage, SQL TDE (encryption of the whole database) and Cosmos DB, when policy says keys must be in an HSM |
| **Managed HSM** | A dedicated HSM pool for **one customer only** (single-tenant) at **FIPS 140-3 Level 3** (firmware moved from 140-2 in 2025). It has its own local RBAC and a **security domain** (the recovery data) that you hold. | Regulated workloads where a customer or regulator wants keys in hardware no one else shares, and you control how the keys are recovered |
| **Azure Cloud HSM** | A separate product, **GA since March 2025** | Apps that need to talk to the HSM directly, not through a Key Vault-style API. Check the current docs for the interfaces it supports. |

#### What changed in 2026: RBAC by default, and old APIs retiring

Key Vault has two permission systems for its data plane:

- **Vault access policies** are the old system: a list of identities and permissions for each vault. Contributor is a control-plane role. Anyone with Contributor on the vault can edit these policies and give themselves access to the data. This is a well-known way to gain extra rights.
- **Azure RBAC** uses data-plane roles such as Key Vault Secrets User, Key Vault Secrets Officer, Key Vault Crypto User and Key Vault Administrator. You can assign them on the whole vault or on one item. PIM, access reviews and Policy control them, the same as everything else.

These facts change your templates:

- With control-plane **API version 2026-02-01 or later**, **new vaults use Azure RBAC by default**: `enableRbacAuthorization` is `true`. To use access policies, you must set it to `false` yourself.
- **Existing vaults do not change.**
- **Old control-plane API versions go away in steps.** The preview versions retire from **28 February 2027**. For the stable versions before 2026-02-01 the date was 27 February 2027, but Microsoft put it off until further notice. The **data plane is not affected**, so apps that read secrets keep working. What breaks one day is anything that *creates or updates* vaults with a retired API version: Bicep, Terraform, scripts, or the portal extension in old tools.
- The tools that use the new default are **Azure CLI 2.90+** and **Az PowerShell 16.3+**.

For example, take the morning after an API version retires. The Shop still reads the payment partner's key, and customers notice nothing. But a pipeline with that version in its template can't create the vault for the next product.

> **Watch out!** Write `enableRbacAuthorization: true` in every template, even though new vaults now use it by default. Then a redeploy never depends on the API version or the default. Suppose a template without this setting redeploys an old access-policy vault. Check the current docs for what happens then. Do not find out in production.

> **Mini-challenge:** Seven people have Contributor on the resource group of a vault. The vault stores the payment partner's key. Which of them can read the key if the vault uses access policies? What if it uses Azure RBAC?
>
> <details><summary>Answer</summary>
>
> With **access policies**, all seven can. Contributor can edit the vault's access policies. So any of them can give themselves permission to get secrets and read the key. Only a control-plane log entry is left behind.
>
> With **Azure RBAC**, none of them can. Contributor has no rights on the data. It also cannot create role assignments. So reading a secret needs a separate data-plane role such as Key Vault Secrets User, which goes through PIM. This one difference is why RBAC became the default.
>
> </details>

#### Soft delete, purge protection and the vault lifecycle

- **Soft delete** keeps deleted vaults and items so you can get them back. They are kept for 7 to 90 days (default 90). It is on for all vaults, and you cannot turn it off.
- **Purge protection** stops anyone, even a subscription Owner, from permanently deleting a soft-deleted vault or item before that time ends. **Once on, you cannot turn it off.** Azure services that use your vault for customer-managed keys require it.

Together they protect you from the worst Key Vault accident. Someone deletes and purges the vault that holds a database's customer-managed key. Then nobody can ever read the database again.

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

> **Know the limit:** soft delete and purge protection protect against deletion. They do not stop an identity that is allowed to read secrets and then leaks them. Also, you cannot turn purge protection off again. Turn it on in a short-lived dev environment, and every deleted vault keeps its name until its wait ends. Use it wherever real keys are kept. Think before you use it on test sandboxes you will throw away.

People often forget a side effect: a soft-deleted vault **still keeps its name** for the retention period. Suppose a pipeline deletes `kv-horizon-shop-dev-uks` and creates it again at once. The create fails because the name is taken. Recover the vault instead, or use a different name in short-lived environments.

#### When to use it and when not

Use Key Vault when:

- a **secret must exist** and there is no better option, such as a payment provider's API key or a partner's webhook secret;
- you need **customer-managed keys** for Storage, Azure SQL Database TDE, Cosmos DB, disks or other services;
- you need **TLS certificates** that renew automatically for App Service, Application Gateway or Front Door;
- you need **signing keys** that the app can use but can never copy out.

Don't use it when:

- the "secret" is a **connection string to an Azure service that accepts Entra tokens**. Delete the secret and use a managed identity. Key Vault is for secrets that are still there after that cleanup. It is not a better hiding place for secrets that should not exist.
- you need **application settings and feature flags** (switches that turn features on and off). Use **App Configuration**. It can hold Key Vault *references* (pointers) to the few values that are really secret. It is covered in [Chapter 7](#azs-observability-devops).
- your app would **read a secret on every request**. Key Vault throttles (limits) the number of calls to each vault. Keep secrets in memory and reload them when they rotate. Check the current service limits page for the numbers.
- you want **one vault for everything**. Use one vault per app per environment per region. In a shared vault, every identity with access can see every other app's secrets. One throttled app also slows everyone down.

**Managed HSM or Key Vault Premium?** Choose Premium unless you have a specific need for your own dedicated hardware or control of the security domain. Managed HSM has a fixed hourly price for the pool, even when you do not use it.

"They ask about keys," says Vikram. "Let's take the biggest one."

"It also costs money at night," says Ashok. "Do they ask for hardware of our own?"

Shweta reads the row again. They ask where the keys are, who can delete them, and if you can undo it.

Managed HSM also adds a duty. If you lose the security domain and the required number of its keys, nobody can recover what is in the HSM.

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

> **Know the limit:** Key Vault protects a stored secret and controls who may fetch it. After an app reads it, the secret is a normal string in memory. It can still end up in logs and crash dumps. Purge protection stops deletion. It does not stop a wrong new version, but you can still get the older versions.

**Edge cases and exceptions:**

- **Rotation without overlap.** You change the payment partner's key and cancel the old one at once. Then every app copy that still has the old value saved fails until it reloads. Instead, keep two valid keys at the partner for a while, then remove the old one.
- **A customer-managed key that disappears.** If you disable the key, or remove the Storage account's access to the vault, nobody can read the data it encrypts. That is the purpose of CMK, and also the risk. Alert on key disable and delete. Keep the access assignments in IaC.
- **Private vault, public runner.** When public access is off, a pipeline on a public runner (a shared build machine) cannot write secrets. Deploy from private runners, as in [Chapter 7](#azs-observability-devops).
- **Certificates from other certificate authorities.** Automatic renewal works with the authorities that Key Vault connects to. For others, you must renew and add them by hand, so set an expiry alert.

#### Production configuration checklist

| Area | Dev/test | Production standard |
|---|---|---|
| SKU | Standard | Standard for secrets and certificates. Premium where keys must be in an HSM. Managed HSM only when a written requirement says so. |
| Granularity | One per app per environment | **One vault per app per environment per region**, for example `kv-horizon-shop-prod-uks` and `kv-horizon-shop-prod-weu` |
| Permission model | RBAC | **RBAC, set explicitly.** A Policy blocks `enableRbacAuthorization: false`. |
| API version | 2026-02-01 or later | Every template and module uses **2026-02-01 or later**, without waiting for a new retirement date. Pipelines use Azure CLI 2.90+ or Az PowerShell 16.3+. |
| Roles | Secrets Officer for developers in dev | Apps get **Key Vault Secrets User** or **Crypto User** on their own vault only. People get Officer roles through PIM. Nobody has Key Vault Administrator permanently. |
| Network | Public access with firewall | **Public network access off.** A **Private Endpoint** in the spoke (the app's network) with the `privatelink.vaultcore.azure.net` private DNS zone. Allow the trusted Microsoft services bypass only where a service needs it. |
| Deletion | Soft delete (always on) | Soft delete with **90-day retention** and **purge protection on** |
| Rotation | Manual | Expiry dates on every secret. Event Grid sends **near-expiry events** to a rotation function. Certificates renew automatically at a set percentage of their lifetime. |
| Logging | — | Send `AuditEvent` logs to Log Analytics. Alert on access from an unexpected identity, or a sudden rise in denied requests. |
| Threat protection | — | **Defender for Key Vault** on production subscriptions |
| HA and DR (high availability and disaster recovery) | — | Key Vault copies data inside the region. Where a paired region exists, it copies there too, for read-only failover. Check the current availability docs for your regions. HorizonCloud still keeps a vault in each region, because the UK South and West Europe systems must run on their own. |
| Managed HSM extras | — | At activation, download the **security domain** with a quorum (a minimum number, for example 2 of 3) of RSA key pairs. Different people keep them in different places. Test recovery once a year. |
| Cost traps | — | You pay for each operation. An app that reads a secret on every request pays for it and gets throttled. Operations with HSM keys cost more than with software keys. Managed HSM is billed per hour per pool. |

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

`kv-hzn-shared-prod-uks` held 23 secrets for four apps (illustrative). Ritu's plan moves each app to its own RBAC vault, one app at a time:

| Day | Step | What could go wrong | How it's checked |
|---|---|---|---|
| 1 | Create the four new vaults on API 2026-02-01, with RBAC set explicitly, purge protection on and Private Endpoints | The template still uses an old API version | A pipeline lint (automatic check) fails on any version before 2026-02-01 |
| 2 | Copy each app's secrets into its own vault | A secret goes into the wrong vault | Compare the secret list with the app's settings |
| 3 | Give each app's identity Key Vault Secrets User on its own vault | The role is not active yet at deploy time | A staging test reads one secret as the app |
| 4 to 7 | Point each app to its new vault, one by one, Shop last | Checkout reads an old address during the sale | Update App Configuration references in Git and release them with the app |
| 8 to 21 | Watch the old vault's `AuditEvent` logs | Something unknown still reads it | Every read shows who called. One nightly report job appeared on day 9. |
| 22 | Remove all access and delete the old vault | Something is found late | Soft delete keeps it recoverable for 90 days |

The Policy exemption `kv-shared-migration` (later in this chapter) expires on 31 January 2027. That date puts the plan's deadline in writing, so it is not just a hope.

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
  --administrators "<shweta-object-id>" "<ritu-object-id>" --retention-days 90
az keyvault security-domain download --hsm-name mhsm-hzn-pay-prod-uks \
  --sd-wrapping-keys ./sd1.cer ./sd2.cer ./sd3.cer --sd-quorum 2 \
  --security-domain-file ./mhsm-hzn-pay-prod-uks-sd.json
```

This is the vault in Bicep, using the 2026-02-01 API with every safety setting written out. It shows the shape only, so check the current API version and property names.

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

> **Try this yourself:** In a test subscription, create a vault with purge protection on. Delete it, then try `az keyvault purge`. Read the error. Then run `az keyvault recover`. Ten minutes of this is the best way to remember what each protection does.

#### Field notes

> **War story:** Shweta's review found that `kv-hzn-shared-prod-uks` used access policies. Seven people had Contributor on its resource group "for deployments". Any of them could have added an access policy for themselves and read the payment provider's key. Only a control-plane log entry would show it. The template used `Microsoft.KeyVault/vaults@2023-07-01`, a version that is due to retire (the date was put off).
>
> HorizonCloud split the shared vault into one vault per app and moved them to RBAC. It updated every template to 2026-02-01. It also added a deny policy, so nobody can create a new access-policy vault.

> **Interview tip:** *"What happens to a pipeline whose Bicep still deploys `Microsoft.KeyVault/vaults@2023-07-01`, when that API version retires?"* In one line: its control-plane calls fail. The date for the stable versions was 27 February 2027, and Microsoft put it off until further notice. Apps that read secrets through the data plane keep working. So update the API version and set `enableRbacAuthorization` explicitly.

> **Mini-challenge:** Learn's media Storage account uses a customer-managed key in `kv-horizon-learn-prod-uks`. On a Saturday, a contractor's clean-up script deletes the vault. Purge protection is on. What do learners see, and how do you recover?
>
> <details><summary>Answer</summary>
>
> When Storage can no longer reach the key, requests for the encrypted data start to fail. So videos stop playing. Check the current docs for how long the service keeps working with a saved copy of the key.
>
> Recovery is quick because the vault is only soft-deleted. Run `az keyvault recover`, and the key returns with its access settings. Without purge protection, a purge would have made the data unreadable **for ever**.
>
> Afterwards, stop it happening again. Add a delete lock or Deployment Stack deny settings on the vault. Give the contractor's role through PIM, not permanently.
>
> </details>

> 🔗 **Deep dive:** [Key Vault: for the secrets that must exist](#sec-managed-identity/h-key-vault-for-the-secrets-that-must-exist) covers item types, the access-policy way to gain extra rights, and rotation. There is a reusable [Key Vault standard](#sec-managed-identity/h-template-3-key-vault-standard). The RBAC change is an interview question in [Q32 of the Security Tier 2 bank](#sec-interview-tier2/h-q32-key-vault-azure-rbac-or-access-policies-what-changed-recently). To mount secrets into pods, see [The Secrets Store CSI driver: Key Vault as a volume](#k8s-secrets-config/h-the-secrets-store-csi-driver-key-vault-as-a-volume).

---
### Microsoft Defender for Cloud

#### What it is and the problem it solves

**In plain English:** Defender for Cloud does two jobs. It checks your Azure setup against a security checklist and gives you a score. And for the plans you pay for, it watches your workloads for live attacks and raises alerts.

**Microsoft Defender for Cloud** is Azure's cloud-native application protection platform (one tool that protects cloud apps). Its two jobs are easy to mix up:

1. **Cloud security posture management (CSPM)** answers "is everything set up safely?". It keeps checking your resources against a benchmark (a standard checklist). It gives you a **secure score**, lists recommendations (suggested fixes) and links findings to legal and industry standards.
2. **Cloud workload protection (CWP)** answers "is something attacking us right now?". Separate plans watch servers, containers, storage, databases, APIs, Key Vault, App Service and AI services. They raise **security alerts**.

**An everyday comparison:** a building. CSPM is the building inspector who walks round once a day with a checklist. The fire door on floor 3 is held open. The alarm panel on floor 5 has no battery.

CWP is the guard on each floor who reacts when someone really tries a door at 03:00. You need the inspector everywhere. You hire guards for the floors that hold something valuable.

But this inspector writes the report and never fixes the door. And this guard sounds the alarm and doesn't chase anyone. Policy and your teams do the fixing. Sentinel and the on-call team do the chasing.

These are the plans:

| Group | Plan | Notes |
|---|---|---|
| Posture | **Foundational CSPM** | **Free.** Secure score, recommendations against the Microsoft cloud security benchmark, list of your assets |
| Posture | **Defender CSPM** | Paid. Adds deeper checks such as attack paths (routes an attacker could take) and the cloud security explorer, scanning without installed software, and governance features. **CIEM** (permission management) is now here too, after Entra Permissions Management retired. Check the current plan comparison for exactly what each plan includes. |
| Workload | **Defender for Servers Plan 1 and Plan 2** | Plan 2 gives more than Plan 1. Check the current comparison. |
| Workload | **Defender for Containers** | You pay per virtual CPU on the worker nodes. Posture, scanning images in the registry without installed software, live threat detection through a sensor, and an admission controller (blocks bad containers) |
| Workload | **Defender for Storage** | Watches activity, plus **malware scanning** of uploaded blobs |
| Workload | **Defender for Databases** | Azure SQL, open-source relational databases and Cosmos DB |
| Workload | **Defender for AI Services** | You pay per 1,000 tokens. Threat protection for AI workloads. Check the current docs for what it can detect. |
| Workload | **Defender for APIs** | Plans 1 to 5. Check which plan matches your API traffic. |
| Workload | **Defender for App Service** and **Defender for Key Vault** | Threat detection for those services |

> **Watch out!** This chapter gives **no prices**. Each Defender plan is billed differently: per server per hour, per virtual CPU, per storage account plus scanned data, per 1,000 tokens, or per API call level. The prices change often. Before Ashok approves a plan, price it against your own list of resources on the current pricing page.

#### When to use it and when not

Use it:

- **everywhere for posture.** Foundational CSPM is free. It is the fastest way to answer "what's our current posture score?" on the questionnaire.
- with **Defender CSPM on production subscriptions**, when you need to see attack paths, not just a flat list of 400 findings. For example: "this VM with a critical weakness faces the internet *and* has a managed identity that can reach the customer database";
- with **workload plans where the asset is valuable or exposed**. Examples are VMs and AKS nodes, and Storage accounts that accept uploads from the internet. Others are production databases, Key Vault, public APIs and AI endpoints.

Do not use it as:

- **A SIEM** (a system that collects and analyses security events). Defender raises alerts. **Microsoft Sentinel** connects them with identity, network and app logs. It runs searches for threats and can respond automatically. Send Defender's alerts to Sentinel. Do not expect Defender to be your security operations centre.
- **An enforcement tool** (one that forces rules). Defender *recommends*. **Azure Policy** *enforces*. Defender's benchmark is itself delivered as a Policy initiative (a group of policies). But making a recommendation "deny" is a Policy decision.
- **A reason to turn everything on in dev.** Say you turn on Defender for Servers Plan 2 on 60 short-lived dev VMs. You get a large bill that you could easily avoid.

"So when Defender sees an open storage account, it closes it?" asks Amit.

"No, it tells us," says Shweta. "Then one of us has to stand up and close it."

If you already use another company's CNAPP (cloud protection platform), decide on purpose. Keep Foundational CSPM, because it is free and works with Azure tools. Do not pay twice for the same workload protection.

> **Know the limit:** Defender tells you what is wrong and what looks like an attack. It does not stop a bad deployment, and it does not handle the response for you. The secure score measures how much of a checklist you meet, not how safe you are. A score of 78% with the wrong 22% missing can be worse than 60%. For example, the missing part may be the one storage account that everybody can read. It also only sees the subscriptions and workloads where its plans are on.

**Edge cases and exceptions:**

- **Exemptions raise the score.** An exemption (skipping a recommendation) raises the score but fixes nothing. Give each one a reason, an owner and an end date. Report the number of exemptions next to the score.
- **The malware scanning limit.** When an account reaches its monthly scanning limit, new uploads are not scanned until next month. Alert on the limit, and set it to match your real upload volume.
- **Alert fatigue** (too many alerts). Hundreds of low-severity alerts teach people to ignore the important ones. Send alerts by severity. Hide alerts with suppression rules only when you write down why.
- **Scanning without software is not live protection.** It finds weak images and disks. To catch a live attack inside a container, you need the Defender sensor on the cluster.

#### Production configuration checklist

| Area | Standard |
|---|---|
| Scope | Turn plans on **at management group level (above subscriptions) through Policy or IaC**, so every new subscription is covered from day one |
| Posture | Foundational CSPM everywhere. **Defender CSPM** on production subscriptions. Review the secure score monthly, with an owner and a target. |
| Servers | Plan 1 or Plan 2 on production VMs and AKS nodes, chosen using the current plan comparison. Off, or Plan 1, in sandboxes. |
| Containers | Defender for Containers on production AKS clusters, with the sensor installed and image scanning on the container registry |
| Storage | Defender for Storage on accounts that hold customer data or accept uploads. **Malware scanning on upload containers**, with a monthly scanning limit per account. Decide what happens to a harmful file: tag it, or move or delete it automatically. Check the current options. |
| Data | Defender for Databases on production SQL, PostgreSQL and Cosmos DB |
| Secrets and APIs | Defender for Key Vault on production vaults. Defender for APIs on API Management instances that face the internet, with a plan that fits your traffic. |
| AI | Defender for AI Services on Foundry and Azure OpenAI endpoints that face users |
| Alert routing | **Set security contacts yourself** (a shared security mailbox and on-call). Do not leave it as "subscription owners". |
| Export | **Continuous export** of alerts and recommendations to Log Analytics or Event Hubs. Connect **Sentinel** to Defender for Cloud. |
| Standards | Add the compliance standards that matter to you, for example ISO 27001 or PCI DSS v4.0.1. The dashboard then links findings to the required controls. |
| Exemptions | Exempt a recommendation only with a reason, an owner and an end date |
| Cost traps | Plans left on in dev and sandbox. Malware scanning with no limit. A Defender for APIs plan sized for traffic you do not have. The Log Analytics cost of data from continuous export. |

#### Reference architecture

Policy turns Defender plans on at the management group. Alerts and recommendations go to `log-horizon-sec-prod-uks`, the security Log Analytics workspace in the Security subscription. Sentinel and the on-call team use them from there.

This workspace is kept separate on purpose from the operations workspace `log-horizon-prod-uks` ([Chapter 7](#azs-observability-devops)). Sentinel runs on it, and Shweta's team controls who can access it and how long data is kept. Product teams can read their own app logs. They must not be able to read or delete sign-in and audit records.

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

What happens to an alert after Defender raises it decides whether anyone acts. This is the path HorizonCloud set up for malware found in an upload.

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

In Shweta's first week on Foundational CSPM, the dashboard shows 412 recommendations and a secure score of 41% (illustrative). Reading all of them from the top would take a month. Instead, she sorts them by how many score points each fix gives back.

For each one she asks one question: "does this lead to customer data?"

| Finding | Leads to customer data? | Fix | Owner |
|---|---|---|---|
| Storage account allows anonymous blob read | Yes, directly | Turn anonymous access off and enforce it with Policy. See [Chapter 3](#azs-storage). | Ritu |
| Storage key in a Function app setting | Yes. Anyone who can read app settings gets full access to Learn media. | Use a managed identity, then turn shared key off | Amit |
| Key Vault without purge protection | Indirectly. If you lose the CMK, you lose the data. | New vaults, with purge protection on | Ritu |
| Owners without phishing-resistant MFA | Yes. If one admin is tricked, the attacker reaches everything. | Conditional Access and PIM | Shweta |
| Defender plans off on production | It is the alarm system | Choose plans by how valuable the asset is | Ashok prices them, Shweta turns them on |

Two weeks later, the score is 63%. More important, the attack-path view in Defender CSPM no longer shows a route from the internet to learner data. That is the sentence for the questionnaire, with the score as supporting proof.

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

The same plans in Bicep at subscription level. This shows the shape only, so check the current API version, plan names and sub-plan values.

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

In a landing zone, you normally do not run these for each subscription. The Azure Landing Zones accelerators (ready-made setup code) assign built-in `deployIfNotExists` policies at the management group. These turn on the plans you choose. Then you change one parameter file, not 30 subscriptions.

> **Try this yourself:** Use a test subscription that has only Foundational CSPM. Open Defender for Cloud and sort the recommendations by how many score points each would give back. Fix the top three and watch the score change the next day. You will have this conversation with Vikram every month.

#### Field notes

> **War story:** In the first week after HorizonCloud turned on Defender for Storage, malware scanning found an infected zip file. A course author had uploaded it from a hacked home laptop. Defender did its job.
>
> But the alert went to the default receivers, the subscription Owners. Two days earlier, those permanent Owner roles had moved into PIM. So the message reached nobody. Shweta found it two days later while checking the dashboard. Nobody did anything wrong. Each change made sense on its own.
>
> HorizonCloud now sets security contacts itself and sends every alert to Sentinel. It also moves harmful files to a quarantine (isolation) container automatically.

> **Interview tip:** *"Foundational CSPM versus Defender CSPM, in one line?"* Foundational CSPM is the free, always-on benchmark check with a secure score. Defender CSPM is the paid plan that adds context, such as attack paths, scanning without installed software and permission management. So you fix the findings that really lead somewhere.

> **Mini-challenge:** Ritu uses Policy to turn on Defender plans at the Landing zones management group. A month later, Ashok sees the Defender cost on the bill has tripled. Sandbox is a separate management group. What is the most likely cause, and what do you check first?
>
> <details><summary>Answer</summary>
>
> Landing zones holds the dev and test subscriptions as well as production. So they got the production plans too. The usual causes are Servers Plan 2 on dozens of short-lived dev VMs, and malware scanning on test upload accounts.
>
> First, run `az security pricing list` in each subscription to see which plans are on where. The fix is to give dev and test their own assignment settings: Foundational CSPM plus Plan 1 at most. Do not turn plans off by hand, because Policy would turn them back on.
>
> </details>

> 🔗 **Deep dive:** [Defender for Cloud at the platform level](#az-ops-hybrid/h-defender-for-cloud-at-the-platform-level) shows Defender in a platform operations baseline (the basic standard setup). [GitHub Advanced Security, its Azure DevOps sibling, and Defender for Cloud](#sec-devsecops/h-github-advanced-security-its-azure-devops-sibling-and-defender-for-cloud) shows how it fits with code scanning. The AKS plan is in [Defender for Containers: the alarm system](#k8s-security/h-defender-for-containers-the-alarm-system). The Observability and SRE track covers alert routing and incident handling, starting at [its story page](#sre-story).

---

### Azure Policy

#### What it is and the problem it solves

**In plain English:** Azure Policy is a set of rules. Azure checks them every time anyone creates or changes a resource. It can refuse the change, fix it without asking, or just record that a rule was broken.

**Azure Policy** checks every create and update request to Azure Resource Manager (the Azure management service) against your rules. It also checks every existing resource. It can block a request that breaks a rule, change it, record it, or deploy something alongside it.

**An everyday comparison:** a town's building rules. RBAC decides *who* may build. Policy decides *what* may be built. No extension may be higher than two floors. Every new house gets a smoke alarm. Nothing is built on land that floods.

- The planning office stops some things before building starts (`deny`).
- An inspector reports some things afterwards (`audit`).
- Some things are fixed automatically, like the council fitting a smoke alarm in every new house (`deployIfNotExists` and `modify`).

But a planning office reads each request once. Policy also checks everything already built, on a schedule. A rule you assign today can make hundreds of old resources non-compliant overnight, even though nobody changed them.

There are **11 effects** (actions a rule can take): `addToNetworkGroup`, `append`, `audit`, `auditIfNotExists`, `deny`, `denyAction`, `deployIfNotExists`, `disabled`, `manual`, `modify` and `mutate`. (`addToNetworkSecurityGroup` does not exist. The real effect is `addToNetworkGroup`, used by Azure Virtual Network Manager.)

For example, a new storage account arrives with public access and without a cost tag. A `deny` rule refuses it. A `modify` rule adds the tag. An `audit` rule lets it pass and writes it down.

Azure checks them in a fixed order: `disabled`, then `append` and `modify`, then `deny`, then `audit`, then `manual`, then `auditIfNotExists`, and `denyAction` last. After the resource provider (the Azure service that creates it) succeeds, `auditIfNotExists` and `deployIfNotExists` run.

The main parts:

- a **definition** is one rule;
- an **initiative** (policy set) is a group of rules, such as the Microsoft cloud security benchmark that Defender for Cloud uses;
- an **assignment** applies a definition or initiative at a scope (management group, subscription or resource group), with parameters and an **enforcement mode** (whether it really acts);
- an **exemption** excuses a scope from an assignment, as a *waiver* or *mitigated* (handled another way), best with an end date;
- a **remediation task** (a fix-up job) applies `deployIfNotExists` or `modify` to resources that already exist, using the assignment's managed identity.

**Azure Blueprints is retiring**, and the dates have moved:

- 31 July 2026: no new definitions or versions.
- 31 October 2026: no changes to definitions and no new assignments.
- **31 December 2026: no changes to assignments.** That is four weeks from now.
- **31 January 2027: the API is turned off, and remaining blueprint locks (deny assignments) are removed.**

The replacement is two things. **Template Specs** store templates and versions. **Deployment Stacks** handle assignment, lifecycle and deny settings (who cannot change resources). Stacks are the preferred option and have been GA since May 2024.

Do you use blueprint locks to protect a hub network (the shared central network)? Those protections disappear on 31 January 2027. A stack's deny settings must replace them first.

#### When to use it and when not

Use Azure Policy for:

- **guardrails on resource settings**. Allow only UK South and West Europe regions, to keep HorizonCloud's data where it must be. Block public network access on data services. Require TLS 1.2 at least. Use Key Vault RBAC only, and keep shared key access off on Storage;
- **deploying basic settings automatically**: diagnostic settings to Log Analytics, Defender plans, and the Defender for Containers sensor, through `deployIfNotExists`;
- **tagging** (labels on resources): require or copy `costCentre` and `product` tags with `modify`, so Ashok's cost reports split cleanly;
- **compliance proof**: a dashboard that shows the auditor which resources meet which control, over time.

Do not use it for:

- **Who can do what.** RBAC and PIM do that.
- **Stopping admins deleting certain resources.** Use Deployment Stacks deny settings or resource locks. Policy's `denyAction` can block deletes in some cases, but read its limits first.
- **Sign-in conditions.** Conditional Access does that.
- **Application behaviour and most data-plane actions.** Policy sees management requests (ARM) and resource settings, not what your app does with a database row. Some resource providers offer data-plane modes, such as Key Vault object properties and AKS through Gatekeeper. Treat those as special features, not a general rule.

**Compared with related tools:** RBAC is *who*. Policy is *what*. Locks and Deployment Stack deny settings are *don't touch this*. Defender for Cloud *checks* and recommends, and it uses Policy to do the checking.

> **Know the limit:** Policy judges management requests and resource settings. It cannot see inside a VM, an app or a database row. `deny` only stops new and updated resources. Existing ones are reported, not removed. Policy also cannot give anyone access. It only limits what people who have access can build.

**Special cases:**

- **No alias, no rule.** You can only write a condition on a property that has a Policy alias (a name Policy uses for that property). Check with `az provider show` or the built-in definitions before you promise a rule.
- **`Indexed` mode skips some types.** It only checks resources that support tags and location. Rules about resource groups, or types with no location, need mode `All`.
- **Exemptions that are too wide.** An exemption on a subscription excuses everything in it, including resources created later. Exempt the smallest scope, with an end date.
- **Fix-ups without roles.** A `deployIfNotExists` assignment may have an identity without the roles the definition needs. Then it reports non-compliance, and its remediation tasks fail. Give exactly the roles the definition lists.

#### Production configuration checklist

| Area | Standard |
|---|---|
| Scope | Assign at **management groups**: the intermediate root (top of your tree) for global rules, Landing zones for workload rules, Sandbox for lighter rules. Avoid one-off rules on single subscriptions. |
| Source | **Use built-in definitions first.** Write your own only when there is no built-in one. Keep them in a policy-as-code repository (rules stored as code) with pull request review. |
| Rollout | Start new assignments with `enforcementMode: DoNotEnforce` or the `audit` effect. Read the compliance results, tell the teams, then switch to `deny`. Make the effect a parameter, so the switch is a one-line change. |
| Remediation identity | `deployIfNotExists` and `modify` assignments have a **managed identity** (user-assigned, so you can repeat the setup) with only the roles the definitions list |
| Exemptions | Every exemption has a category, a reason, an owner and an **end date**. Review them monthly. |
| Baseline | Allowed locations. Block public network access on Storage, Key Vault, SQL and Cosmos DB. Key Vault RBAC only. Storage shared key off. Minimum TLS. Diagnostic settings deployed. Required tags. Defender plans on. |
| Blueprints | List any remaining assignments and **replace locks with Deployment Stack deny settings before 31 January 2027** |
| Evaluation | Compliance results arrive late. New and updated resources are checked quickly, but a full check of existing resources runs on a schedule. Run a check on demand in pipelines. Check the current docs for timings. |
| Cost | Policy on Azure resources is free. Some features for hybrid machines (your own servers), such as machine configuration on Arc servers, may cost money, so check current pricing. |
| Traps | Using `modify` or `append` on resources managed by Terraform or Bicep causes drift (code and reality differ) and plans that never become clean. So put the fix in the template too. A `deny` set straight to Enforce breaks pipelines without warning. |

> **Aha!** The safest way to roll out a `deny` policy is to make it boring. Run it in audit for two weeks. Publish the list of non-compliant resources with their owners. Fix them. Only then change the parameter. If anyone is surprised when it starts blocking, you moved too fast.

#### Reference architecture

HorizonCloud's management group tree follows the Azure Landing Zones design. It includes the Security management group announced in July 2025. Each level has the rule sets that apply to everything below it.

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

Look at the order of checks for one request. It shows why a `modify` policy can fix something that a `deny` policy would otherwise block.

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

The field notes below describe a failure on a Friday in month 6. After it, Ritu ran the same rule again, this time the careful way. The counts are illustrative.

| When | Step | Result |
|---|---|---|
| Week 0, Monday | Assign it at Landing zones with the effect set to `Audit` | No deployment can fail |
| Week 0, Wednesday | Read compliance results | 37 non-compliant resources across 9 owners, including every diagnostics account from Amit's old template module |
| Week 1 | Publish the list with owners and a how-to page. Fix the shared template module so it is private by default. | 31 fixed by their owners |
| Week 2 | Short exemptions with end dates for the rest, such as a storage account that serves a public website on purpose | 6 exemptions, each with a reason and an end date |
| Week 3, Tuesday 10:00 | Announce it, then change the parameter to `Deny` | One line in the parameter file |
| Week 4 | First real block: a new test account in a feature branch | The error message names the policy, and its description links to the how-to page. Fixed in ten minutes. |

"More than three weeks, for one rule?" asks Vikram.

"Last time we did it in one Friday evening," says Ritu. "You remember the Friday evening."

#### Configure it

This is a custom definition that blocks Key Vaults without RBAC, with the effect as a parameter. It shows the shape only, so check the alias name with `az provider show` or the Policy extension in VS Code.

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

This rule also blocks a request that leaves the property out, because a missing field does not equal `true`. This is on purpose. It forces every template to write `enableRbacAuthorization: true`, which matches the Key Vault standard above.

There is also a built-in definition for the same rule. Check whether it fits before you keep a custom one.

Assignments, fix-up jobs and an exemption with the CLI:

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
  --description "Shared vault being split per app; owner Ritu"

# Ask for a fresh compliance scan from a pipeline
az policy state trigger-scan --resource-group rg-horizon-shop-prod-uks
```

> **Mini-challenge:** A blueprint lock created in month 1 protects HorizonCloud's hub network. It is now December 2026. What happens on 31 January 2027, and what should Ritu do this month?
>
> <details><summary>Answer</summary>
>
> On 31 January 2027, the Blueprints API is switched off. Any remaining blueprint locks (deny assignments) are removed. So the hub loses its protection, with no warning. From 31 December 2026, you cannot even edit the assignment.
>
> This month, Ritu should deploy the hub again as a **Deployment Stack**. She sets `denySettings.mode` to `denyWriteAndDelete` (or `denyDelete`) and excludes the platform pipeline's identity. She checks that the stack's deny assignment is in place. Only then does she remove the blueprint assignment.
>
> </details>

#### Field notes

> **War story:** In month 6, someone assigned "Storage accounts should disable public network access" with the `deny` effect at the Landing zones management group. It was 17:30 on a Friday. Twenty minutes later, Amit's urgent fix for a broken checkout page failed to deploy. His template created a small Storage account for diagnostics with the default public access. The error message named the policy, but he had never heard of it.
>
> The policy was right, and so was Amit. The problem was the rollout. HorizonCloud's rule is now: two weeks in audit, a published list of affected resources and owners, an announcement, then deny. Each assignment's description links to a page that explains how to comply.

> **Interview tip:** *"Your organisation still uses Azure Blueprints. What's the deadline, and what replaces it?"* In one line: on 31 January 2027 the API is turned off and blueprint locks are removed. (New assignments have been blocked since 31 October 2026.) So move templates to Template Specs, and move assignments and locks to Deployment Stacks with deny settings.

> **Mini-challenge:** Ritu assigns a `modify` policy that adds a `costCentre` tag to every resource group. Within a day, the Learn team complains. Every Bicep what-if (preview) and every Terraform plan now shows changes they did not make. Who is right, and what is the lasting fix?
>
> <details><summary>Answer</summary>
>
> Both are right. The policy did its job. Now the templates disagree with what is deployed. Each run wants to remove the tag, and Policy keeps adding it back. So the difference never goes away.
>
> The lasting fix is to write the tag into the templates too, from the same parameter. Then the policy is a safety net that rarely acts. For Terraform, do not take the shortcut of ignoring tag changes, because it hides real drift. The simple rule: `modify` catches what the templates missed, and the templates should miss almost nothing.
>
> </details>

> 🔗 **Deep dive:** The full topic is in [Azure Policy, RBAC and deployment stacks](#az-governance-policy). See these sections in particular. [All eleven effects](#az-governance-policy/h-all-eleven-effects). [The order Azure evaluates effects in](#az-governance-policy/h-the-order-azure-evaluates-effects-in). [deployIfNotExists and modify: remediation with a managed identity](#az-governance-policy/h-deployifnotexists-and-modify-remediation-with-a-managed-identity). [Blueprints: what is retiring and when](#az-governance-policy/h-blueprints-what-is-retiring-and-when). [Deployment stacks: lifecycle plus deny settings](#az-governance-policy/h-deployment-stacks-lifecycle-plus-deny-settings). For the policy-as-code pipeline, see [The policy-as-code pipeline](#az-governance-policy/h-the-policy-as-code-pipeline).

---
### Microsoft Purview

#### What it is and the problem it solves

**In plain English:** Purview finds and labels sensitive information in Microsoft 365 and other places it covers. It stops that information leaving where it should not, and keeps a record of who did what. A separate part of Purview, the data catalogue, is retiring.

**Microsoft Purview** is a family of Microsoft products for data security, compliance (following laws and rules) and data governance (managing what data you have). The name covers several very different tools. Since November 2026, the most important thing to know is **which part of Purview you mean**.

**An everyday comparison:** think of Purview as a large public records office with three departments:

1. **The marking room (data security).** Clerks stamp every document Public, General, Confidential or Highly Confidential. The stamp stays with the document. Guards at the exits stop Highly Confidential papers from leaving in someone's bag.
   - **Information Protection** covers sensitive information types (patterns such as card numbers), classification and **sensitivity labels**. Labels can encrypt and mark files and emails.
   - **Data Loss Prevention (DLP)** covers rules that find and block sensitive data leaving through email, Teams, SharePoint, devices and other covered places.
   - **Data Security Posture Management (DSPM)** and **DSPM for AI** show the state of your sensitive data. They also show how that data flows into AI apps such as Microsoft 365 Copilot.
2. **The archive and evidence room (compliance).** This department keeps the records an auditor or investigator asks for. **Audit** records what users and admins do. The wider Purview compliance family also includes eDiscovery (legal search), data lifecycle and records management, Insider Risk Management, Communication Compliance and Compliance Manager.
3. **The catalogue room (data governance).** This holds the **Unified Catalog**, the **Data Map**, workflows and the classic Azure Purview governance screens. It is a list of every dataset with its owner, business terms, lineage (where the data came from) and data quality.

But a real clerk reads every page before stamping it. Purview's automatic classification looks for patterns. So it misses personal data that does not look like a pattern. It also flags numbers that only look like one. Labels chosen by people still matter.

**The catalogue room is closing.** Here are the exact facts:

- On **12 November 2026**, Microsoft announced the **retirement of Microsoft Purview data governance**: **Unified Catalog, Data Map, Workflows and classic Azure Purview governance**.
- **End of support is 12 November 2027.**
- **You cannot create new Purview data governance accounts.** Existing features are in **maintenance mode** (kept running, not improved) until the end date.
- The new portal (`purview.microsoft.com`) and the old governance portal (`web.purview.azure.com`) both follow the 2027-11-12 date for their governance parts.
- Microsoft is moving data governance into **Microsoft Fabric**, built on the **OneLake catalog**. Its **Govern** area covers Fabric domains, endorsement (marking data as promoted, certified or master data) and governance reports.
- Unified Catalog ideas are still documented but will retire with it. These include governance domains, data products, glossary terms, critical data elements, OKRs, health controls, **data quality** and access policies. Data quality features that only became GA in 2026 are included. No tutorial should present Unified Catalog as a choice for the future.

**The other two rooms stay open.** The announcement says Purview **data security and compliance**, including **classification, sensitivity labels and DLP**, are **not affected**. Fabric's own documentation says Purview gives information protection, DLP, audit and compliance for OneLake.

For any other compliance tool you rely on, check its status in the current announcement. Do not assume. As announced, the retirement only covers data governance.

**A note on the name DSPM for AI.** It was called **"AI Hub"** during preview. It became **Data Security Posture Management for AI** when it became GA at Ignite in November 2024. "Purview AI Hub" is now only the old name.

A newer, combined **DSPM** experience is in preview. It renames the older ones to "DSPM (classic)" and "DSPM for AI (classic)". The date of that change is not confirmed, so check which one your tenant shows.

#### When to use it and when not

Use Purview's data security and compliance solutions when:

- you hold **personal data** in Microsoft 365, Fabric or other covered places. Examples are shoppers' addresses, learners' names and progress, and employee records. You must also show the insurer that this data is labelled and protected;
- you need **DLP**, for example to stop a spreadsheet of learner records being emailed outside the company or pasted into an AI tool you have not approved;
- staff use **Microsoft 365 Copilot or other AI apps**, and you need DSPM for AI to see which sensitive data goes into prompts and answers;
- an investigation or legal request needs **audit** records of who opened or shared what.

Do not use Purview for:

- **A new data catalogue.** Do not start Unified Catalog or Data Map in December 2026. Use the **OneLake catalog** for Fabric, and **Unity Catalog** for Azure Databricks.
- **Application permissions.** A sensitivity label on a file does not replace RBAC on a Storage container. It also does not replace row-level security (rules on who sees which rows) in a database. Labels protect documents and emails. Your app must still check who may see which row.
- **Custom apps you have not checked.** Which custom apps and Foundry-based agents DSPM for AI can watch has changed during 2025 and 2026. So check the current docs before you rely on it for the Horizon Insights assistant. Keep your own redaction (hiding sensitive text) and logging as the main protection there.

**Compared with related tools:** Defender for Cloud protects **resources** (is the Storage account exposed?). Purview protects **the data inside them** (is this file a learner export, and is it leaving?). Azure Policy enforces **resource settings**. Entra decides **who** gets in.

> **Know the limit:** Purview protects files, emails and covered data stores. It does not protect the rows inside your app's database, and a label does not control who can query a table. DLP only sees the places it covers and that you have paid a licence for. It cannot see a learner export copied to an unmanaged device or an uncovered SaaS (online software) tool.

**Special cases:**

- **Numbers that look similar.** A 16-digit order number can look like a card number. Use the built-in types, which check digits and nearby words. Also set a minimum count, as in the NINO (National Insurance number) rule below.
- **Encryption hides content from other tools.** Services that search or process files may not be able to read encrypted documents. Encrypt only the top label. Test search and partner access first.
- **Users can lower a label.** You can allow this with a written reason. Require one, and review every month any change down from Highly Confidential.
- **Maintenance mode still costs money.** Existing governance accounts keep charging for capacity and scans until you delete them. Stop scans you no longer need now, not in November 2027.

#### Production configuration checklist

| Area | Standard |
|---|---|
| Licensing | Information protection, DLP, audit and DSPM features depend on your Microsoft 365 or Purview licence. Some are pay-as-you-go. Check the current licensing guide before you design. This chapter gives no prices. |
| Label taxonomy (the list of labels) | **Four or five labels, not twenty**: Public, General, Confidential, Highly Confidential. Add a sub-label for learner personal data if the insurer requires it. Publish them to everyone, and set a **default label** for new documents. |
| Label protection | Encrypt only the top label or labels. Test with partners before you encrypt anything they must open. |
| DLP | Start policies in **simulation (test) mode**, then show policy tips (warnings), then block. Cover email, SharePoint and OneDrive, Teams and devices, as your licence allows. Use sensitive information types for UK ID numbers and payment card numbers. |
| DSPM for AI | Turn it on with its recommended policies, so you can see when AI tools touch sensitive data. Review the reports monthly with the data protection officer. |
| Audit | Check auditing is on, and check how long your licence keeps records. Export logs you need for longer to your own storage or Sentinel. |
| Admin roles | Give Purview role groups through PIM. Keep the people who write DLP policies separate from the people who investigate alerts. |
| Privacy | In some countries, monitoring insider risk and messages needs a legal reason and approval from a works council (staff committee) or HR. Hide user names in alerts where the product allows it. |
| Governance exit | **List every Purview account**, with its scans, glossary, domains, data products and lineage. Export what you want to keep. Rebuild it in the OneLake catalog, or in Unity Catalog for Databricks. Shut the accounts down well before **12 November 2027**. |
| Existing accounts meanwhile | Keep private endpoints and managed identities on existing accounts until you shut them down. Lock them against deletion until you have checked the export. |
| Cost traps | Existing Data Map capacity and scans keep charging until you delete the account. Scans of sources you no longer care about. DLP and DSPM features turned on without checking your licences. |

> **Watch out!** People will tell you "Purview is retiring." It is not. Purview's **data governance** is retiring. Suppose someone turns off sensitivity labels or DLP because of that headline. Then the insurer's answer about protecting personal data becomes false at once. Always say which part you mean.

#### Reference architecture

This is what HorizonCloud keeps in Purview, and what moves to the OneLake catalog:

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

This is Nisha's plan to leave the governance work she started in month 4. The end-of-support date is real and fixed. The other dates are HorizonCloud's own targets.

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

The insurer's HR team sends Horizon Learn a list of 600 employees. By mistake, it includes National Insurance numbers. A support agent forwards it to the encoding agency to set up course groups. This is what the DLP rule below does at each stage of its rollout:

| Stage | Policy mode | What the support agent sees | What the security team sees |
|---|---|---|---|
| Weeks 1 to 2 | Simulation | Nothing. The email is sent. | A match in the simulation report: 600 NINOs, outside recipient |
| Weeks 3 to 4 | Policy tips | A warning before sending: "This contains UK National Insurance numbers" | Matches, plus whether the agent ignored the warning and why |
| Week 5 onwards | Block | The send is blocked, with a link to the data handling page | An alert, sent to the security mailbox |

"600 numbers went out, and the rule only watched?" asks Sunita.

"Yes. In simulation, it may not stop anything," says Shweta. "But now we know that it finds a real problem, and not only false alarms."

Shweta asked the agency to delete the list, recorded the incident, and moved the rule to policy tips the next week. The real cause was fixed at the source. The insurer now sends lists without NI numbers, because Learn never needed them.

#### Configure it

Sensitivity labels and DLP policies are Microsoft 365 items at tenant level. They are not Azure resources, so there is no `az` command or Bicep resource for them. You manage them in the Purview portal, or as code through **Security & Compliance PowerShell**.

These cmdlets (PowerShell commands) have existed for a long time. But parameter details change, so treat this as shape only and check the current cmdlet reference.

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

For leaving the governance features, the Azure work is to list and protect the existing accounts:

```bash
# Find every Purview account across subscriptions
az graph query -q "resources
  | where type =~ 'microsoft.purview/accounts'
  | project name, resourceGroup, location, subscriptionId" -o table

# Check one account's network exposure while it is in maintenance mode
az resource show -g rg-horizon-insights-prod-uks -n pview-horizon-insights-prod-uks \
  --resource-type Microsoft.Purview/accounts --query "properties.publicNetworkAccess"
```

A delete lock in Bicep stops anyone removing the account and its metadata before Nisha has checked the export. Remove the lock as the last step when you shut it down. Check the current API version for `Microsoft.Purview/accounts`.

```bicep
resource purview 'Microsoft.Purview/accounts@2021-12-01' existing = {
  name: 'pview-horizon-insights-prod-uks'
}

resource keepUntilExported 'Microsoft.Authorization/locks@2020-05-01' = {
  name: 'keep-until-governance-export-verified'
  scope: purview
  properties: {
    level: 'CanNotDelete'
    notes: 'Purview data governance retires 2027-11-12. Remove after export sign-off. Owner: Nisha.'
  }
}
```

> **Try this yourself:** Use a Microsoft 365 developer or trial tenant. Create a DLP policy in simulation mode for credit card numbers. Email yourself a test card number from a published test set. Then read the simulation results. You will see what *would* have been blocked, and how many false alarms a rule gives, before it affects anyone's work.

#### Field notes

> **War story:** In month 4, Nisha added Horizon Insights' Azure SQL sources and the Fabric lakehouse to a new Purview account. She and the analysts spent three weeks writing 120 glossary terms. When the retirement warning appeared on 12 November 2026, the first message in the team chat was "so all that was wasted?".
>
> It was not. The glossary terms, owners and domain boundaries are the hard part of governance. They move into Fabric domains and OneLake catalog descriptions. The tool retires, not the thinking. The real risk was the opposite. Someone suggested turning off "the Purview stuff" completely. That would have removed HorizonCloud's sensitivity labels and DLP too.

> **Interview tip:** *"Microsoft announced that Purview data governance is retiring. What exactly retires, when, and what stays?"* In one line: on 12 November 2026, Microsoft announced that Unified Catalog, Data Map, Workflows and classic governance will retire. Support ends on 12 November 2027, no new governance accounts can be made, and governance moves to the Fabric OneLake catalog. Purview's data security and compliance tools (sensitivity labels, classification, DLP) are not affected.

> **Mini-challenge:** Nisha's analysts ask if they can keep adding new Horizon Insights datasets to the Unified Catalog until November 2027, "since it's still supported". What do you advise?
>
> <details><summary>Answer</summary>
>
> Do no new work in it. It is still supported, but it is in maintenance mode with a fixed end date. So every new entry is work you will have to do again.
>
> Register new datasets in Fabric domains and the OneLake catalog now. Treat the Purview catalogue as read-only history until you export it and delete the account. The glossary ideas move across, but the tool does not. And do not let "Purview is retiring" affect labels or DLP, which stay.
>
> </details>

> 🔗 **Deep dive:** [Purview data governance is retiring: what it means and where to move](#de-quality-governance/h-purview-data-governance-is-retiring-what-it-means-and-where-to-move) works through the move for a data platform. It is also an interview scenario in [Q47 of the Data Engineering Tier 3 bank](#de-interview-tier3/h-q47-microsoft-announced-on-2026-11-12-that-purview-s-data-governance-features-unified-catalog-data-map-are-retiring-with-end-of-support-on-2027-11-12-omniretail-uses-purview-for-scanning-glossary-and-adf-lineage-what-s-your-plan). DSPM for AI in an AI governance programme is in [DSPM for AI in Microsoft Purview](#llmops-governance/h-dspm-for-ai-in-microsoft-purview). [Chapter 8](#azs-ai-data) covers Fabric and the OneLake catalog.

---

## Decision matrix for this chapter

> [!TIP]
> Remove secrets first, then protect the ones that are left.

Use this when someone asks "which service handles this?". Each row is one question from the insurer's list.

| Need | Service | Configure it as | Don't confuse it with |
|---|---|---|---|
| Staff and admin sign-in, MFA, device rules | **Microsoft Entra ID** | P1 or P2, basic Conditional Access rules, phishing-resistant MFA for admins, break-glass accounts | External ID, which is for customers |
| Time-limited admin rights | **Entra ID PIM** | Eligible, not active. Approval and a short maximum time. | Permanent Owner "just in case" |
| Customer and learner sign-up and sign-in | **Entra External ID** (external tenant) | A separate production tenant, very few user details, MFA, a custom domain through Front Door | Azure AD B2C, which has not accepted new customers since 1 May 2025 |
| Partner staff access | **B2B collaboration** in the workforce tenant | Access packages with an end date, reviews every quarter | Local accounts in the external tenant |
| App sign-in to Azure | **Managed identity** | One user-assigned identity per app per environment, data-plane roles, local auth off | Connection strings in Key Vault |
| Pipeline and pod sign-in | **Workload identity federation** | Federated credential on a user-assigned identity, with an exact subject | Client secrets in pipeline variables |
| Outside API keys and certificates | **Key Vault Standard** | RBAC set explicitly, purge protection, Private Endpoint, API 2026-02-01 or later | App Configuration, which is for settings |
| HSM-backed customer-managed keys | **Key Vault Premium** | As above, with HSM keys | Managed HSM by default |
| HSM for one customer, with your own security domain | **Managed HSM** | Named people hold the security domain quorum, and recovery is tested | Key Vault Premium |
| Posture score and recommendations | **Defender for Cloud**, Foundational CSPM | On everywhere, with an owner and target for the score | Azure Policy, which enforces |
| Attack paths, CIEM, deeper posture checks | **Defender CSPM** | Production subscriptions | Entra Permissions Management, retired 1 November 2025 |
| Finding threats on workloads | **Defender workload plans** | Choose plans by how valuable the asset is. Malware scanning on uploads. Export alerts. | Sentinel, which is the SIEM |
| Stopping bad settings | **Azure Policy** | Initiatives at management groups, audit then deny, remediation identity | RBAC, which is about who |
| Protecting the hub from deletion | **Deployment Stacks** deny settings | `denyWriteAndDelete`, pipeline identity excluded | Blueprints, whose API is turned off on 31 January 2027 |
| Labelling and protecting personal data | **Purview Information Protection and DLP** | A small set of labels, a default label, DLP in simulation first | Purview data governance |
| Sensitive data in AI tools | **Purview DSPM for AI** | Recommended policies, monthly review | "Purview AI Hub", the old name |
| Data catalogue, glossary, lineage | **Fabric OneLake catalog** (or Unity Catalog for Databricks) | Domains, endorsement, owners | Purview Unified Catalog, which retires on 12 November 2027 |

> **Know the limit:** each row names the *first* control for a question, not the only one. Layers answer the insurer's questions. Policy prevents. Defender detects. PIM limits who can get around either one. Logs prove all three happened. If you name only one service per question, it sounds like a single point of failure.

When you draw this chapter on a whiteboard, two things matter most. **When** a control acts (before a change, or after it). And **what** it looks at (identities, or resources and data):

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

> **Mini-challenge:** The insurer asks: "How do you prevent insecure resources from being deployed?" A junior engineer writes: "We use Microsoft Defender for Cloud with a secure score of 78%." Why is that the wrong answer, and what is the right one?
>
> <details><summary>Answer</summary>
>
> Defender for Cloud **finds** unsafe settings after they exist. It does not prevent them. The question is about prevention, and that is **Azure Policy**. Use `deny` assignments at the landing zone management groups (public network access, Key Vault RBAC, allowed locations, minimum TLS), started in audit mode first. Add RBAC and PIM, so only pipelines deploy to production.
>
> Mention Defender as the detective control that catches anything Policy does not cover. Give the score as proof of posture, not of prevention.
>
> </details>

### Production checklist

A summary you can paste into HorizonCloud's security standard. The person in brackets owns each line.

**Identity (Shweta)**

- Two break-glass accounts, protected with FIDO2, excluded from Conditional Access, with an alert on every use.
- Basic Conditional Access rules, turned on after report-only testing: MFA for all, legacy authentication blocked, phishing-resistant MFA for admins.
- No permanent Owner, User Access Administrator or Global Administrator. Everything goes through PIM.
- User consent limited, with the admin consent workflow on.
- No client secrets on app registrations. At least two owners on each.
- Sign-in and audit logs in Log Analytics.

**Customers (Vikram)**

- An External ID production tenant, separate from dev and test.
- Very few sign-up details, MFA on, self-service delete, logs kept.
- Move users off the home-grown password table. Then delete its password hashes 90 days after the switch.

**Workloads and secrets (Ritu)**

- One user-assigned managed identity per app per environment, created by IaC.
- Local auth off on Storage, Service Bus, Event Hubs, Cosmos DB and Azure SQL.
- Pipelines deploy through federated credentials linked to GitHub environments.
- One Key Vault per app per environment per region, with RBAC set explicitly, purge protection on, public access off and a Private Endpoint.
- Every Key Vault template on API **2026-02-01** or later, and pipelines on Azure CLI 2.90+, without waiting for a new retirement date.
- Secrets have expiry dates and are rotated using near-expiry events.

**Posture and guardrails (Shweta and Ritu)**

- Policy turns on Defender plans at the management groups. Defender CSPM on production. Workload plans by asset value.
- Security contacts set explicitly. Alerts sent to the central workspace and Sentinel.
- Policy initiatives at the management groups: audit first, then deny, with remediation identities and exemptions that expire.
- Deployment Stack deny settings replace blueprint locks before **31 January 2027**.

**Data (Nisha)**

- Sensitivity labels published with a default. DLP for learner and payment data, moved from simulation to blocking.
- DSPM for AI reviewed monthly.
- List, export and rebuild the Purview governance content in the OneLake catalog, then delete the account before **12 November 2027**.

**Cost (Ashok)**

- Price every paid plan against your current resources before you turn it on.
- Defender plans off or reduced in sandboxes.
- A limit on malware scanning.
- Purview Data Map charges stopped when the account is shut down.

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

Three weeks after the questions arrived, HorizonCloud sent back its answers. A dozen said "in progress, with a date" instead of "done". The insurer's security lead said it was the most believable set of answers they had seen from a start-up, because every gap had an owner and a deadline. Horizon Learn's pilot started in month 7.

## Check your understanding

1. A new consumer app in 2026 needs customer sign-up on Microsoft's platform. Azure AD B2C or Entra External ID, and why?

<details><summary>Answer</summary>

Entra External ID in an external tenant. B2C has not accepted new customers since 1 May 2025. Existing tenants get support, but no new features, until at least May 2030.

</details>

2. On the day an old Key Vault control-plane API version retires, which stops working: apps that read secrets, or the pipeline that deploys vaults with `Microsoft.KeyVault/vaults@2023-07-01`?

<details><summary>Answer</summary>

The pipeline. It calls the control plane with the retired version. The data plane is not affected, so apps that read secrets keep working.

</details>

3. An app's managed identity has Contributor on a Storage account. Can it read blobs with Entra auth?

<details><summary>Answer</summary>

No. Contributor is a control-plane role. Reading blobs needs a data-plane role such as Storage Blob Data Reader, best on just one container.

</details>

4. Defender raises a high-severity alert and nobody hears about it. Which two settings would have fixed that?

<details><summary>Answer</summary>

Set security contacts yourself (a shared mailbox and on-call, not "subscription owners"). And turn on continuous export of alerts to the security workspace and Sentinel.

</details>

5. Why does a new `deny` policy start in audit mode, and what is the last step before you turn it on?

<details><summary>Answer</summary>

So you can see what it would block and fix that first. The last step is to announce the change, with a how-to page linked from the assignment. Then you change one parameter.

</details>

6. Someone says "Purview is retiring". What exactly retires, and what stays?

<details><summary>Answer</summary>

Purview data governance retires: Unified Catalog, Data Map, Workflows and classic governance. Support ends on 12 November 2027. Sensitivity labels, classification, DLP, audit and DSPM for AI stay.

</details>

## Key takeaways

- **Use separate doors.** Staff and partners use the Entra ID workforce tenant. Customers use an Entra External ID external tenant. Azure AD B2C has not accepted new customers since **1 May 2025**. Existing tenants are supported until at least **May 2030**, with no new features.
- **Remove secrets before you protect them.** Managed identities and workload identity federation remove most passwords and keys. Turn off local auth, or the old way in stays open. Prefer **user-assigned identities** for anything built by IaC.
- **Key Vault is for what is left.** New vaults use **RBAC** by default from API **2026-02-01**, but still set it yourself. Old control-plane API versions retire in steps, and the data plane is not affected. Purge protection stops a deleted vault from taking your encrypted data with it.
- **Managed HSM brings duties.** Use it only when a written requirement asks for single-tenant hardware or control of keys. Take the security domain quorum as seriously as the keys.
- **Defender detects; Policy prevents.** Foundational CSPM is free and belongs everywhere. Put paid plans where the assets are valuable. Set where alerts go. Do not quote Defender prices without checking the current page.
- **Roll out policy slowly.** Audit, publish, fix, then deny. The Blueprints API is turned off on **31 January 2027**, so move locks to Deployment Stack deny settings now.
- **Say which part of Purview you mean.** On **12 November 2026**, Microsoft announced that data governance (Unified Catalog, Data Map) will retire. Support ends on **12 November 2027**, and it moves to the **Fabric OneLake catalog**. Information protection, DLP and compliance stay. DSPM for AI is the GA name of the old "AI Hub".
- **Every retirement date needs an owner.** Half of the work in this chapter came from dates, not features.

Next, [Chapter 7](#azs-observability-devops) covers the services for monitoring, DevOps and developer tools. These carry the logs and alerts. The interview banks start at [Tier 1](#azs-interview-tier1). The full lookup table is in [the chooser](#azs-chooser).

## Next steps

- [Chapter 7: Observability, DevOps and developer platform services](#azs-observability-devops)
- [Which Azure service should I pick?](#azs-chooser)
- [Interview bank, Tier 3](#azs-interview-tier3)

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
