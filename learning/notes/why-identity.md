---
title: Ch 14 · Identity, tokens and secrets
track: Why This Service?
date: 2026-12-25
summary: Who may enter, what they may do, and how a program proves who it is. Managed identity or a password, a cookie or a token in the browser, Key Vault or app settings, RBAC or ABAC, each with the facts that decide and the AWS twin.
---

Every cloud interview comes to security sooner or later. The first question is easy: "How do users log in?" The next one is harder: "And why not a simple password in the settings?" This page gives you the reasons, for people and for programs.

## Learning objectives

After reading this page, you'll be able to:

- Explain authentication, authorisation, OAuth and OIDC in one minute, without mixing them
- Choose the right sign-in flow for a website, a phone app, a background job and a chain of APIs
- Check a JWT step by step, and say what happens when it's stolen or too old
- Defend managed identity against client secrets, certificates and access keys
- Decide between Key Vault and app settings, and between RBAC and ABAC
- Name the AWS twin of each part

## In short

**The choice:** let **Microsoft Entra** sign people in, let **managed identity** sign programs in, and keep the few secrets that remain in **Key Vault**.

**Not when:** managed identity doesn't work for a program that runs outside Azure without a trusted token of its own, or for a partner system that only accepts an API key.

One rule holds all of this together. A credential that doesn't exist can't be stolen. So first remove secrets, then hide the rest, then plan for the day when one leaks. For browsers the same idea means: keep tokens on the server and give the browser only a protected cookie.

## The story

Monday, 10:20, Mango Basket. A laptop of the seller support team was stolen on Sunday. Shweta from security stands at the desk of Rohan.

"Which tokens were in the browser?" asks Shweta.

"The access token and the refresh token," says Rohan. "In localStorage. But the access token dies after about an hour."

"And the refresh token?"

Rohan opens the documentation and gets quiet.

Kavita, who holds many interviews, pulls up a chair. "Three questions, Rohan. First: can we stop the thief now, or do we wait? Second: the order API has a database password in its settings. Who has seen it?"

"Everybody who worked on it," says Rohan. "Maybe eleven people. Two have left."

"Third: when did we last change it?"

"Never. We were afraid that something breaks."

Shweta writes three lines on the board: *token in the browser, password in the settings, nobody dares to change it.*

"I can move the password to Key Vault today," says Rohan. "Then it's safe."

"Safer," says Kavita. "But the order API must show something to open Key Vault. What does it show? Another password?"

Rohan looks at the board. "So why not remove the password completely?"

"Good question," says Kavita. "Why not? And who would tell the database that it's really our order API?"

## What it is

**Authentication** answers "Who are you?". **Authorisation** answers "What are you allowed to do?". They're two steps, and the second one needs the first.

An **identity provider** (a service that checks people and programs and then vouches for them) does the first step. On Azure that's **Microsoft Entra ID**, earlier called Azure Active Directory or Azure AD. After the check, it gives out a **token**, a short signed text that says who somebody is or what they may call.

Think of a hotel. The reception looks at your passport once. Then you get a key card. The doors don't ask for your passport again, they only read the card. The card opens your room, but not the kitchen.

The comparison stops fitting at one point. The hotel can switch off a card at once. A signed token stays valid until it expires, if nobody builds an extra check.

This picture shows the three places where a proof is needed at Mango Basket.

```mermaid
flowchart TB
  U["Customer<br/>browser or phone"] -->|"1 · sign in"| E["Entra External ID<br/>identity provider"]
  U -->|"2 · protected cookie"| B["Web server<br/>BFF"]
  B -->|"3 · access token"| A["Order API"]
  A -->|"4 · managed identity"| S["Azure SQL"]
  A -->|"4 · managed identity"| K["Key Vault"]
  K -.->|"secret of the payment partner"| A
```

People prove themselves in step 1. The browser proves itself in step 2. Programs prove themselves in steps 3 and 4.

## Words you need

| Word | Simple meaning |
|---|---|
| OAuth 2.0 | A standard for permission: an app may call an API, often for a user |
| OIDC (OpenID Connect) | A layer on top of OAuth that tells the app who signed in |
| ID token | Proof of the sign-in, made for the app that asked for it |
| Access token | The pass for one API. The API checks it |
| Refresh token | A long-living pass that only gets new access tokens |
| Claim | One fact inside a token, for example a user number or a role |
| JWT | JSON Web Token: header, payload and signature, joined by dots |
| JWKS | A public list of keys that lets everybody check signatures |
| PKCE | A one-time secret that makes a stolen login code useless |
| Service principal | The account of a program in Entra ID |
| Managed identity | A service principal whose credential Azure creates and changes for you |
| RBAC and ABAC | Access by role, and access by attributes such as city or department |
| BFF | Backend for Frontend: a small server that belongs to one user interface |
| mTLS | Both sides of a TLS connection show a certificate |

## The parts and settings

These are the settings that decide whether your sign-in is safe. Limits are as of December 2026 and they change, so check them before a design is final.

| Setting | What it does | What I'd choose for Mango Basket and why |
|---|---|---|
| Tenant kind | A workforce tenant is for staff. An external tenant is for customers | Both. 2 million customers don't belong in the staff directory |
| Redirect URI | The only addresses that may receive the login answer | Exact addresses, no wildcard, or an attacker can catch the answer |
| Flow | How an app gets a token | Authorization code with PKCE for people, managed identity for programs |
| Access token lifetime | Default is a random value from 60 to 90 minutes. You can set 10 minutes up to one day | Keep the default. Shorter only for admin tools |
| Refresh token lifetime | 90 days for most apps, 24 hours for a single-page app. You can't configure it | The BFF holds it on the server |
| Conditional Access | If-then rules after the first login step, for example "admin portal needs MFA" | MFA for all staff, managed devices for admins |
| Kind of managed identity | System-assigned lives and dies with one resource. User-assigned lives alone and can be shared | User-assigned, one for each service. Its rights exist before the first deployment |
| Role assignment | Who + which role + where. Up to 5,000 in one subscription | Small roles on one resource, for example Key Vault Secrets User |
| Key Vault permission model | Azure RBAC or the older access policies | RBAC, because one system shows all rights |
| Soft delete and purge protection | Deleted secrets can come back, and nobody can remove them early | Soft delete is always on for new vaults. I'd switch on purge protection in production |

Entra roles and Azure roles are two different systems. **Entra roles** control the directory, for example who may create users. **Azure RBAC roles** control resources, for example who may restart an app. A person can be powerful in one and have no rights in the other.

## The screens you should know

You'll meet the same few pages again and again: Identity, Access control, App registrations and the secrets of a vault.
<!-- shots:start -->

**App registration.** Expose an API page of an app registration.

<img src="shots/app-registration-expose-api.webp" width="1400" height="892" loading="lazy" alt="App registration: Expose an API page of an app registration.">

- **Application ID URI**: unique name of your API in tokens.
- **Add a scope**: a permission that client apps can ask for.
- **Authorized client applications**: clients that skip the consent question.
- **Certificates & secrets**: how the app proves who it is.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/19dc440b260f50dc24f8f164a52f90034f986100/articles/active-directory/develop/media/quickstart-configure-app-expose-web-apis/portal-02-expose-api.png">source</a>, 2020, made smaller. The portal changes over time.</p>

**Managed identity.** Identity page of an app with system assigned identity on.

<img src="shots/managed-identity-system.webp" width="997" height="477" loading="lazy" alt="Managed identity: Identity page of an app with system assigned identity on.">

- **System assigned**: lives and dies with this one resource.
- **User assigned**: separate identity that many resources share.
- **Status**: On creates the identity, then give it roles.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/app-service/media/app-service-managed-service-identity/system-assigned-managed-identity-in-azure-portal.png">source</a>, 2023, made smaller. The portal changes over time.</p>

**Role assignment.** Role assignments of a resource group.

<img src="shots/rbac-role-assignments.webp" width="1106" height="675" loading="lazy" alt="Role assignment: Role assignments of a resource group.">

- **Role**: what the member may do.
- **Scope**: assignments from above are shown as Inherited.
- **Type**: user, group, app or managed identity.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/role-based-access-control/media/shared/rg-role-assignments.png">source</a>, 2026, made smaller. The portal changes over time.</p>

**Role assignment.** Permissions inside the built-in role Storage Blob Data Reader.

<img src="shots/rbac-role-definition.webp" width="1189" height="656" loading="lazy" alt="Role assignment: Permissions inside the built-in role Storage Blob Data Reader.">

- **Actions**: management operations on the resource.
- **DataActions**: operations on the data itself.
- **Storage Blob Data Reader**: read only, a least privilege role.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/role-based-access-control/media/role-assignments-portal/select-role-permissions.png">source</a>, 2021, made smaller. The portal changes over time.</p>

**Key Vault.** Access configuration tab when creating a key vault.

<img src="shots/keyvault-create-access.webp" width="1400" height="393" loading="lazy" alt="Key Vault: Access configuration tab when creating a key vault.">

- **Azure role-based access control (recommended)**: permissions managed with Azure roles.
- **Vault access policy**: older model, set on each vault.
- **Networking**: tab to limit who can reach the vault.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/22e0ade52c247e5d306a78dc9e392d901eb9c198/articles/key-vault/media/rbac/new-vault.png">source</a>, 2023, made smaller. The portal changes over time.</p>

**Key Vault.** Access control page of a key vault object.

<img src="shots/keyvault-access-control.webp" width="977" height="519" loading="lazy" alt="Key Vault: Access control page of a key vault object.">

- **Add role assignment**: give an identity a role at this scope.
- **Check access**: see what a user or identity can do.
- **Role assignments**: list of who has which role here.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/22e0ade52c247e5d306a78dc9e392d901eb9c198/articles/key-vault/media/rbac/image-8.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**Key Vault.** One version of a secret in a key vault.

<img src="shots/keyvault-secret.webp" width="1118" height="947" loading="lazy" alt="Key Vault: One version of a secret in a key vault.">

- **Secret Identifier**: URL with version, leave version out to follow.
- **Set expiration date?**: marks when the secret must be replaced.
- **Enabled?**: switch a secret off without deleting it.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/22e0ade52c247e5d306a78dc9e392d901eb9c198/articles/key-vault/media/rbac/image-10.png">source</a>, 2020, made smaller. The portal changes over time.</p>

**AWS IAM.** This form makes an identity that a service can use for a limited job.

<img src="shots/aws-iam-role.svg" width="760" height="710" loading="lazy" alt="AWS IAM: This form makes an identity that a service can use for a limited job.">

- **Trusted entity type**: who is allowed to use this role.
- **Permissions policies**: what the role is allowed to do.
- **Use a permissions boundary to control the maximum role permissions**: sets a hard upper limit.
- **Service or use case**: sets the trust policy for that service.

<p class="shot-by">Drawn for this page with the field names of the <a href="https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_create_for-service.html">AWS documentation</a>. It is not a screenshot, and the real page looks a little different.</p>

<!-- shots:end -->

## Token flows: which one and when

OAuth knows several **flows** (ways to get a token). Two questions choose the flow: is there a user, and can the app keep a secret?

```mermaid
flowchart TB
  Q1["Is a user involved?"] -->|"no"| Q2["Does the program run on Azure?"]
  Q2 -->|"yes"| MI["Managed identity"]
  Q2 -->|"no"| CC["Client credentials<br/>federated or with certificate"]
  Q1 -->|"yes"| Q3["Is it the first app<br/>or an API behind it?"]
  Q3 -->|"API behind it"| OBO["On-behalf-of"]
  Q3 -->|"first app"| Q4["Can the device<br/>show a browser?"]
  Q4 -->|"yes"| PK["Authorization code with PKCE"]
  Q4 -->|"no"| DC["Device code, only if allowed"]
```

This table gives the reason for each flow.

| Flow | Use it for | Why, or why not |
|---|---|---|
| Authorization code + PKCE | Websites, single-page apps, phone apps | The user types the password only at the identity provider. MFA works |
| Client credentials | A job at night, a service that calls a service | No user exists. The rights belong to the program, so keep them small |
| On-behalf-of (OBO) | An API that calls the next API for the same user | The next API still sees the user. It only works with a user's token, not with an app-only one |
| Device code | A TV, a printer, a command line without a browser | Attackers can trick users into entering a code. Block it where nobody needs it |
| Implicit | Nothing new | The token came back in the address of the page. Browsers without third-party cookies also break it. Use code + PKCE |
| ROPC (password flow) | Nothing new | The app sees the password. Microsoft says it's incompatible with MFA. The OAuth security standard forbids it |

"But ROPC is only one request," says Rohan. "It's so easy."

"It's easy because it skips the protection," says Kavita. "Turn on MFA, and these users are blocked."

**MSAL** (Microsoft Authentication Library) runs these flows for you and keeps tokens in a cache. In ASP.NET Core you normally use Microsoft.Identity.Web, which sits on top of it. You'll find all flows with code in [OAuth flows](#sec-oauth-flows).

## A JWT from birth to death

This is the complete authentication flow using JWT, from the login to the answer of the API.

```mermaid
sequenceDiagram
  participant U as Browser
  participant B as BFF
  participant E as Entra
  participant O as Order API
  U->>B: Open my orders
  B->>E: Login with state, nonce and code challenge
  E->>U: Login page and MFA
  E->>B: One-time code and state
  B->>E: Code and code verifier
  E->>B: ID token, access token, refresh token
  B->>U: HttpOnly session cookie
  U->>B: Request with cookie
  B->>O: Request with access token
  O->>E: Get public keys, then cache them
  O->>B: Orders of this user only
```

### Who creates the JWT and who validates it?

The identity provider creates it. It collects the claims, adds issuer, audience and end time, and signs everything with its **private key**. The API validates it with the matching **public key**. So the API can check a token, but can't create one.

A JWT is signed, not encrypted. Everybody who holds it can read the payload. Never put a secret or a health detail into it.

### How an API checks a token, step by step

1. Take the token from the header `Authorization: Bearer ...`.
2. Read the key number (`kid`) in the token header. Find this key in the **JWKS**, the public key list of the issuer.
3. Check the signature, and accept only the algorithms you expect.
4. Check the issuer (`iss`): is it our tenant?
5. Check the audience (`aud`): is this token made for *my* API?
6. Check the times (`exp` and `nbf`). .NET allows 5 minutes of clock difference by default.
7. Now authorise: scope, role, and the question "does this order belong to this user?"

Only step 7 is your own business code. The library does the first six. In ASP.NET Core it looks like this:

```csharp
builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddMicrosoftIdentityWebApi(builder.Configuration.GetSection("AzureAd"));

builder.Services.AddAuthorizationBuilder()
    .AddPolicy("ReadOrders", p => p.RequireScope("Orders.Read"));

app.UseAuthentication();   // who are you?
app.UseAuthorization();    // may you do this?

app.MapGet("/orders/{id}", GetOrder).RequireAuthorization("ReadOrders");
```

The order of the two middle lines matters. The app must know the user before it can check the rights.

### Why public keys come as a list

The identity provider changes its signing keys from time to time, and in an emergency at once. That's called **key rollover**. So there's always more than one valid key in the list.

Never copy a key into your settings. Microsoft recommends to cache keys for 24 hours and refresh them every hour. The library does this for you.

The policy `validate-jwt` in [API Management](#why-apim) works the same way. You give it the address of the OpenID configuration. It loads the JWKS from there once an hour and caches it. It answers a bad token with 401. Its default clock tolerance is 0 seconds, so set `clock-skew` if good tokens fail.

### Token replay: state, nonce and PKCE

| Check | The question it answers | What it stops |
|---|---|---|
| state | Is this answer for the login that I started? | A forged answer to the login page |
| nonce | Is this ID token made for this login? | An old ID token that somebody sends again |
| PKCE | Is this the app that asked for the code? | Use of a stolen login code |

**Token replay** means that somebody takes a real token and uses it again. The nonce only protects the login step. It doesn't help if a stolen token goes directly to an API. There the audience check helps: an ID token has the app as audience, so the API must refuse it. A stolen *access* token has the right audience. Against that you need short lifetimes, protected storage and, for high risk, tokens bound to a key or a certificate.

> **Mini-challenge:** a colleague sends the ID token to the order API, "because it also has the user name in it". The API accepts it. What is wrong, and where do you repair it?

<details><summary>Answer</summary>

The API doesn't check the audience, or it lists the wrong one. An ID token is proof for the *app*, not a pass for the API. Repair both sides. The app must ask for an access token with the scope `Orders.Read`. The API must accept only its own audience.

</details>

## Why this one, and not that one

A program can prove itself in five ways. This table compares them for the order API that must read a database and a vault.

| Data point | Managed identity | Federated credential | Service principal + certificate | Service principal + client secret | Access key or SQL password |
|---|---|---|---|---|---|
| Secret that you store | None | None | Private key | A string | A string |
| Who changes it | Azure | Nobody, there's none | You, or Key Vault for connected issuers | You | You |
| Runs where | On Azure, or on servers connected with Azure Arc | GitHub, Kubernetes, other clouds | Anywhere | Anywhere | Anywhere |
| If somebody copies it | No secret to copy, only tokens that expire | Nothing to copy | Works until it's removed or expires | Works until it's removed or expires | Works until somebody changes it |
| Rights | Small roles | Small roles | Small roles | Small roles | An account key opens nearly everything |
| Log shows who it was | Yes | Yes | Yes | Yes | Only "somebody with the key" |
| Limit to know | Group and role claims can be up to 24 hours old | 20 for each app or identity | End date | End date | None |
| What you pay | No extra cost | No extra cost for the basic use | Work for renewal | Work and risk | Low work today, high risk later |

### Managed identity or service principal with a secret?

**Choice for the order API:** a user-assigned managed identity.

A managed identity *is* a service principal. The difference is who looks after the credential. With a normal service principal, you create the secret, store it, change it and remember its end date. With a managed identity, Azure does this, and you never see it.

Here's how authentication actually happens, for example with Key Vault:

1. The order API asks a local address inside the App Service platform for a token.
2. The platform gets the token from Entra ID with a credential that your code can't read.
3. The API sends the token to Key Vault.
4. Key Vault checks the token, then the role of the identity.
5. If both are fine, it returns the secret.

How do I access my Azure SQL Database using a managed identity? Turn on the identity, set an Entra admin on the SQL server, then create a database user:

```sql
CREATE USER [id-order-api] FROM EXTERNAL PROVIDER;
ALTER ROLE db_datareader ADD MEMBER [id-order-api];
ALTER ROLE db_datawriter ADD MEMBER [id-order-api];
```

The connection string has no password, only a method:

```text
Server=tcp:mango-sql.database.windows.net,1433;Database=Orders;
Authentication=Active Directory Managed Identity;User Id=<client id>;Encrypt=True
```

**What you pay:** no money for the identity itself. The work is in roles and in testing on a developer laptop, which needs another identity. The risk: code that runs in the app can use all rights of the identity. So one identity for all services is a bad idea.

**I'd change my mind when** the program runs outside Azure. Then I'd use a **federated credential**: Entra trusts a token from GitHub or a Kubernetes cluster, and there's still no secret. A certificate is next. A client secret is the last choice.

### System-assigned or user-assigned?

**Choice:** user-assigned for services that we deploy often and in several copies.

- A system-assigned identity is born with the resource. You can't give it rights before that, so a first deployment can fail.
- It's deleted with the resource. A new app with the same name gets a new identity, and all roles are gone.
- A deployment slot has its own system-assigned identity. Many teams forget this and then see "access denied" in one slot only.

**I'd change my mind when** the log must show exactly which resource did something, or when rights must disappear together with the resource. Then system-assigned is better.

### Token in the browser or a BFF with a cookie?

**Choice for the shop website:** a **BFF**. The server does the login, keeps the tokens and gives the browser a session cookie.

Three facts decide:

- JavaScript can read `localStorage` and `sessionStorage`. If an attacker gets one script into the page (**XSS**, cross-site scripting), the script can copy the tokens.
- A cookie with `HttpOnly` can't be read by JavaScript. `Secure` sends it only over HTTPS. `SameSite` limits when other sites can cause it to be sent.
- In a browser-only app, the refresh token of Entra ID ends after 24 hours. On a server it can live 90 days, and nobody outside sees it.

Be honest about the limits. A bad script can still send requests *while the page is open*. And cookies bring back **CSRF** (another site makes your browser send a request). So you need an anti-forgery check and a strict SameSite value.

The BFF can also collect data from several APIs into one answer. You'll find code in [Backends for Frontends](#dp-gateway-bff/h-pattern-backends-for-frontends).

**What you pay:** one more server, a session store such as [Redis](#why-redis), and one more hop for each request.

**I'd change my mind when** the app is a small internal tool without sensitive data. Then code + PKCE in the browser with MSAL is fine, with the access token in memory and not in localStorage. A phone app keeps its tokens in the protected storage of the phone (Keychain or Keystore).

### Key Vault or app settings?

**Choice:** ordinary settings in app settings, real secrets in Key Vault, and as few secrets as possible.

App settings aren't as bad as people say. App Service encrypts them when it stores them. The problem is who can read them, and what happens later:

| Question | App settings | Key Vault |
|---|---|---|
| Who can read it? | Everybody who may manage the app, and the running process | Only identities with a data role on the vault |
| Can I see who read it? | Not for each read | Yes, if you switch on the logs |
| Versions and restore? | No | Yes, each change is a new version |
| Keys and certificates? | No | Yes, with automatic renewal for connected issuers |
| Limit | Restart after each change | 4,000 reads in 10 seconds for each vault and region |

Both work together. A **Key Vault reference** puts only the address of the secret into the app setting. App Service loads the value with the managed identity. If you don't name a version, it takes a new version within 24 hours.

**What you pay:** Key Vault costs per operation. The bigger price is a new dependency, so keep secrets in memory.

**I'd change my mind when** the value isn't secret, for example a page size or a feature flag. Then Key Vault is the wrong place. Azure App Configuration or app settings are simpler.

> **Mini-challenge:** the order API reads one secret from Key Vault for every request. Is that fine on a Sunday evening with 1,200 requests a second? And in the festival sale with 6,000?

<details><summary>Answer</summary>

No, never. Sunday: 1,200 × 10 = 12,000 reads in 10 seconds. The limit is 4,000, so two of three reads get the answer 429. Festival: 60,000 reads, 15 times the limit.
Read the secret once at the start, keep it in memory and read again when it stops working. Then 20 servers need 20 reads, not 60,000.

</details>

### RBAC or ABAC?

**Choice:** RBAC first, ABAC only for the questions that roles can't answer.

**RBAC** gives rights to a role: picker, city manager, finance. It's easy to explain and to check in an audit. **ABAC** compares attributes: "a city manager may refund an order only in their own city and below 5,000 credits".

With roles alone, you'd need a role for each city and each amount. In 11 cities with 4 kinds of manager, that's 44 roles. With one attribute it's 4 roles and one rule.

In ASP.NET Core, `[Authorize(Roles = "Manager")]` is role-based. A named policy is policy-based and can check any claim. For a rule about one order, load the order first and then ask `IAuthorizationService`. An attribute on the method runs before the order is loaded, so it can't know the city.

```csharp
public record SameCityRequirement : IAuthorizationRequirement;

public class SameCityHandler : AuthorizationHandler<SameCityRequirement, Order>
{
    protected override Task HandleRequirementAsync(
        AuthorizationHandlerContext ctx, SameCityRequirement req, Order order)
    {
        if (ctx.User.IsInRole("CityManager")
            && ctx.User.FindFirst("city")?.Value == order.City)
            ctx.Succeed(req);
        return Task.CompletedTask;
    }
}
```

Azure itself has both. Azure RBAC is principal + role + scope. Azure ABAC adds a condition to a role assignment, for example "only files with the tag Project=Blue".

**What you pay:** ABAC costs clarity. After a year, nobody knows quickly who can do what. Write tests for the rules and log each refusal.

**I'd change my mind when** the right comes from a relation, for example "people who share this basket". Then a list for each object or a relationship model fits better. More in [authorisation models](#sec-entra-authz/h-authorisation-models-rbac-abac-and-rebac).

### Entra, Okta or our own login?

**Choice:** Entra ID for staff, Entra External ID for customers.

- Your own login means that you build password hashing, reset, MFA and lockout. Mango Basket has 2 platform engineers and no night shift.
- **Azure AD B2C** is the older customer product. New customers can't buy it since 1 May 2025. If you have it, it still works. For something new, take External ID.
- **Okta** and Auth0 speak the same standards, OAuth and OIDC. So your API code stays nearly the same, only issuer and keys change.

**What you pay:** usually by active users. And you depend on this service at each login, not at each API call.

**I'd change my mind when** the company already uses Okta for 200 apps, or needs a feature that External ID doesn't have. Two identity providers for the same people are worse than either one alone.

## TLS: where does the encryption end?

**TLS** encrypts data on the way. Interviewers ask where it stops. There are three ways.

| Way | What happens | Choose it when |
|---|---|---|
| Termination | The gateway decrypts. The rest of the way is plain HTTP | Rarely today. The inner network isn't automatically safe |
| End to end (re-encryption) | The gateway decrypts, looks, then encrypts again to the backend | The normal case. A firewall for web attacks can read the request |
| Passthrough | A layer 4 load balancer (it sees only addresses and ports) forwards the encrypted bytes. Only the backend decrypts | The backend must see the client certificate, or a rule forbids decryption on the way |

Passthrough has a price. A web application firewall can't read encrypted requests, and routing by path isn't possible. **mTLS** goes one step further: the client also shows a certificate. It's useful for a bank or a partner system. More about the gateways in [the way in](#why-network).

## The same job on AWS

AWS has the same jobs with other names. This table shows the twins.

| Azure | AWS | Same | Different |
|---|---|---|---|
| Managed identity | IAM role for EC2, ECS or Lambda | No stored secret, short credentials | A role has a **trust policy**: it says who may take the role |
| Azure RBAC | IAM policies | Smallest rights | IAM policies are JSON and can also forbid. Roles in Azure hang on a scope |
| Entra External ID | Cognito user pool | Sign-up, sign-in, JWT | A Cognito **identity pool** also changes a token into AWS credentials |
| Entra ID for staff | IAM Identity Center | One sign-in for staff | It has its own user list, or takes the users from Entra ID or Okta. It also gives them access to many AWS accounts |
| Key Vault secrets | Secrets Manager | Encrypted, logged, versions | Secrets Manager has built-in rotation. A secret can have 65,536 bytes, in Key Vault 25 KB |
| App Configuration | Parameter Store | Settings by name | Parameter Store holds 4 KB, or 8 KB in the advanced tier. It has no rotation |
| Key Vault keys | KMS | Keys never leave in plain form | KMS is only for keys, not for secrets or certificates |

The surprise for Azure people: in AWS, a role isn't a list of rights that you give to somebody. It's an identity that somebody *takes on* for some time, by default for one hour.

**Secrets Manager or Parameter Store?** Choose Secrets Manager for database passwords, because it can change them for you. Choose Parameter Store for plain settings, because the standard tier has no extra charge. More in [AWS for people who know Azure](#why-aws).

## When it breaks

**What if a laptop with a valid session is stolen?**
- First look: the sign-in log of this user. New country? New app?
- First action: block the sign-in, revoke the sessions and refresh tokens, reset the password.
- Lasting repair: tokens go to the BFF, and Conditional Access asks for a managed device. Remember that an access token already given out can live for 60 to 90 minutes more.

**What if a secret is in a Git repository?**
- First look: who can read the repository, and where was the secret used?
- First action: change the secret *now*. Deleting the commit doesn't help, because copies exist.
- Lasting repair: managed identity, plus secret scanning that stops the push.

**What if all requests suddenly get a 401?**
- First look: one failing token. Compare `iss`, `aud`, `exp` and `kid` with what the API expects.
- First action: if the `kid` is unknown, restart one server so that it loads the keys again.
- Lasting repair: no keys in settings. Let the library load the JWKS.

**What if users get a 403, but the login works?**
- 401 means "I don't know you". 403 means "I know you, but no". So don't look at the login.
- First look: roles and scopes in the token, then the role assignment. Changes of Azure roles can take up to 10 minutes.
- Lasting repair: give rights to the identity directly. If you use groups for a managed identity, a change can take up to 24 hours.

**What if Key Vault answers 429?**
- First look: which app reads, and how often?
- First action: read less and wait longer between tries.
- Lasting repair: keep secrets in memory. Give each system its own vault.

**What if the certificate ended last night?**
- First action: install the new one and check the whole chain of certificates.
- Lasting repair: automatic renewal in Key Vault, an alert 30 days before the end, and a test that the web server really takes the new version.

## Questions they really ask

### Protocols and sign-in

**Why do we need OIDC if Entra ID already provides authentication?**
<details><summary>Answer</summary>

They aren't alternatives. Entra ID is the service that checks people. OIDC is the language that your app and the service speak. It defines how the app sends the user to the login page, how the answer comes back and what an ID token looks like. Because it's a standard, the same app can work with Okta or Cognito.

</details>

**What does PKCE check, and who can redeem an authorization code?**
<details><summary>Answer</summary>

Only the app that started the login can redeem the code. It must send a secret, the code verifier, and the provider compares it with the value from the start of the login.

PKCE works in two steps. Before the login, the app creates a random secret and sends only its hash, the code challenge. Later, it sends the code together with the secret itself. The provider calculates the hash again. If both are equal, it gives the tokens.

So a thief who copies the code from an address or a log can't use it. The limit: PKCE protects the code, not the tokens after it. A bad script in the browser can still steal tokens that are stored there.

*Also asked as: "PKCE: can I redeem this authorization code?" · "What is PKCE?"*

</details>

**How does SSO work, also across completely different domains?**
<details><summary>Answer</summary>

SSO means single sign-on: log in once, use many apps. App A sends you to the identity provider. You sign in, and the provider sets a session cookie for *its own* domain. Later app B sends you to the same provider.

The provider sees its cookie and gives app B a new ID token without asking again. So the domains of A and B can be different. Both apps only have to trust the same provider. Each app gets its own token with its own audience.

</details>

**How do you implement OAuth2 in Azure AD, now Entra ID?**
<details><summary>Answer</summary>

Register the API and define a scope such as Orders.Read. Register the web app, set the exact redirect address and allow the scope. Add Microsoft.Identity.Web to the app.

The app runs the authorization code flow with PKCE, gets an access token and sends it to the API. The API checks signature, issuer, audience, time and scope. In production, use a certificate or a managed identity as credential of the app, not a client secret.

</details>

**What is Claims-based authentication?**
<details><summary>Answer</summary>

The app doesn't ask its own database who the user is. It gets signed facts, the claims, from a provider that it trusts: user number, name, roles, tenant. ASP.NET Core puts them into `HttpContext.User`. Your policies then use these facts. Use the object ID or subject as key, not the email address, because an email can change.

</details>

**What is the difference between Entra ID and Active Directory on our own servers?**
<details><summary>Answer</summary>

Active Directory Domain Services is for a company network: Windows computers, Kerberos, LDAP and Group Policy. Entra ID is a cloud service for web apps and APIs with OAuth, OIDC and SAML. It isn't a domain controller in the cloud. Many companies connect both, so that staff use one account.

</details>

**How do Conditional Access policies work?**
<details><summary>Answer</summary>

They're if-then rules. If finance staff open the money dashboard, then ask for MFA and a managed device. The rules run after the first login step, for example the password.

Signals are user, app, place, device and risk. They don't run on each call of your own API. First run a new rule in report-only mode, and keep two emergency accounts outside of it.

*Also asked as: "How do Conditional Access policies work in Microsoft Entra ID?"*

</details>

### Tokens in real life

**How is a JWT token generated, who creates it and who validates it?**
<details><summary>Answer</summary>

The identity provider, for example Entra ID, creates the JWT after a successful login and signs it with its private key. The API that receives the token validates it with the public key.

The token has three parts. The header names the signing method and the key. The payload holds the claims: who the user is, who made the token, for which API and until when. The signature covers both parts, so a changed letter makes the token invalid.

The app doesn't create the token. It only asks for it and sends it with each call. The limit: a JWT is signed, but normally not encrypted. Everybody who holds it can read it, so no secrets go into it.

*Also asked as: "Who generates the JWT?" · "How is the JWT token being generated?" · "Who creates the JWT and who validates it?"*

</details>

**How does an application validate an incoming JWT or OIDC token?**
<details><summary>Answer</summary>

It checks the signature with the public key of the issuer, and then the issuer, the audience and the end time. Only after that, it looks at scopes and roles to decide what the caller may do.

The public keys come from an address of the identity provider, and the library keeps them for some time. The audience must be my own API. For an ID token from a login, it must be the app itself, and the app also compares the nonce.

In ASP.NET Core, the library does these checks, and I set the tenant and the audience. The limit: a valid token doesn't mean that this order belongs to this user. My own code must check that.

*Also asked as: "How do you validate a JWT?" · "Which checks does an API make on a token?"*

</details>

**How would you build JWT authentication from scratch?**
<details><summary>Answer</summary>

For a real product I wouldn't, I'd use an identity provider. But the steps are clear. Check the password against a slow, salted hash. Build claims with user, issuer, audience and a short end time.

Sign with a private key from a vault and publish the public key. The API checks signature, issuer, audience and time. A shared secret (HS256) also works, but then each API that can check tokens can also create them.

</details>

**How would you implement JWT authentication and authorization in ASP.NET Core?**
<details><summary>Answer</summary>

I register the JWT bearer check with `AddAuthentication` and set the tenant and the audience. Then I define policies for the rights and put `[Authorize]` with the policy name on each endpoint.

With Entra ID, I use the package Microsoft.Identity.Web, because it finds the keys and the issuer of the tenant. In the pipeline, `UseAuthentication` comes before `UseAuthorization`, because the app must first know the user. A policy can ask for a role or for a scope such as Orders.Read.

I also set a fallback policy, so an endpoint without a rule still needs a login. The limit: an attribute can't know if this order belongs to this user. So I load the order first and then ask `IAuthorizationService`.

*Also asked as: "How would you implement token authentication in ASP.NET Core?"*

</details>

**Where should you store the tokens of a web application?**
<details><summary>Answer</summary>

On the server, not in the browser. A small server part, the BFF, keeps the tokens, and the browser gets only a session cookie with `HttpOnly`, `Secure` and `SameSite`.

The reason is bad scripts. JavaScript can read `localStorage`, so one bad script on the page can copy a token and use it from another place. It can't read an HttpOnly cookie. With several servers, the tokens are in a shared, encrypted store such as Redis.

A phone app uses the protected storage of the phone. A small internal tool without a server part can keep the access token in memory. The limit: the browser sends cookies by itself, so I need protection against CSRF.

*Also asked as: "Where should you store the tokens?" · "Is localStorage a good place for an access token?"*

</details>

**How do you handle JWT token expiry in a real application?**
<details><summary>Answer</summary>

Never extend an old token and never switch off the time check. The API answers 401. The client, or better the BFF, uses the refresh token once and repeats the request once.

If this fails, the user signs in again. MSAL already does it: ask it for a token before each call, and it returns the cached one or gets a new one.

</details>

**How would you implement refresh-token functionality?**
<details><summary>Answer</summary>

Create a long random value, not a JWT. Store only its hash, with user, end time and a family number. At each use, replace it in one database transaction: mark the old one as used, create a new one.

If an old one comes again, somebody has a copy. Then cancel the whole family and ask for a new login. This is called rotation with reuse detection.

</details>

**How would you revoke a JWT before its expiration?**
<details><summary>Answer</summary>

You can't delete a signed token that somebody holds. You have three ways. Keep access tokens short and revoke the refresh token: simple, but it leaves a gap of up to 90 minutes.

Keep a deny list of token numbers (`jti`) in Redis until they expire: exact, but one lookup for each request. Or put a version number of the user into the token and compare: it stops all tokens of one user. For Microsoft 365 services, Continuous Access Evaluation does this in near real time.

</details>

**What is token replay, and how is the risk reduced by OIDC and Entra ID?**
<details><summary>Answer</summary>

Token replay means that somebody copies a real token and uses it again. OIDC protects the login with state, nonce and PKCE, and Entra ID keeps access tokens short.

The state shows that the answer belongs to my login. The nonce shows that the ID token was made for this login. PKCE makes a stolen login code useless.

The limit: these three protect the login, not a stolen access token. That one works until it ends, by default after 60 to 90 minutes. So I keep tokens on the server and ask for few scopes. For supported apps and devices, Token Protection in Entra ID also binds the sign-in token to the device.

*Also asked as: "What is Token Replay, and how do you mitigate it with OIDC and Entra ID?"*

</details>

**An attacker steals an ID token and sends it directly to an API. What happens?**
<details><summary>Answer</summary>

The API must refuse it with 401. An ID token is made for the app that asked for the login, so it has the wrong audience.

State and nonce don't help here, because no new login takes place. The audience check in the API helps: it accepts only access tokens that were made for this API. I also check the scope, because an ID token has none.

The danger is an app and an API that share one registration, because then both tokens can have the same audience. So each gets its own. The limit: a stolen access token passes this check. Against that, I need short lifetimes, safe storage or bound tokens.

*Also asked as: "What if somebody replays a stolen ID token in a way that bypasses the login, and no new transaction starts?"*

</details>

**What if an attacker steals an access token?**
<details><summary>Answer</summary>

Until it expires, the API can't see a difference. So make the damage small in advance: short lifetime, one audience, few scopes, no tokens in logs or addresses.

When it happens, block the user, revoke the refresh tokens and put the token number on a deny list if you have one. For payments, bind tokens to a key of the client (DPoP) or to a certificate (mTLS). A copied token is then useless alone.

</details>

**When do you use on-behalf-of, and when client credentials?**
<details><summary>Answer</summary>

Use on-behalf-of when the user matters in the next API: show *my* invoices. The order API changes the user's token into a new one for the invoice API.

Use client credentials when no user is there, for example the job that creates 180,000 invoice PDFs. Never forward the original token to the next API. It has the wrong audience, and each API in the chain could use it again.

</details>

### Programs, pipelines and secrets

**What types of managed identities are there in Azure?**
<details><summary>Answer</summary>

There are two types: system-assigned and user-assigned. The first belongs to one resource and is deleted with it, and the second lives alone and can be shared.

I choose system-assigned when one resource needs its own rights, and these rights should end with it. I choose user-assigned when several copies need the same rights, or when the rights must exist before the first deployment.

In both cases, Azure creates and changes the credential, so I never see a password. The limit: if many services share one identity, it gets too many rights. Then one hacked service can use all of them. So I give each service its own identity.

*Also asked as: "Which different types of managed identity are available in Azure?" · "System-assigned or user-assigned managed identity: what's the difference?"*

</details>

**How does Azure RBAC (role-based access control) work?**
<details><summary>Answer</summary>

A role assignment joins three things: who, which role and where. The role lists the allowed actions, and the place is called the scope, for example one resource group.

"Who" can be a user, a group or a managed identity. The scope has four levels: management group, subscription, resource group and resource. Everything below inherits a right from above. Several assignments add up. When a call comes, Azure collects them and allows the action if one of them contains it.

I give roles to groups, not to single people, and I choose the smallest scope. The limit: a small role on one resource can't take away a large right from above. So very few people should be Owner of a subscription.

*Also asked as: "How does access control with RBAC work in Azure?" · "How does Azure-based access control work?"*

</details>

**How do you implement RBAC and ABAC in an application?**
<details><summary>Answer</summary>

For RBAC, I define app roles in Entra ID, assign them to groups, and the API checks the role in the token. For ABAC, a policy in my code compares facts, such as the city of the user and of the order.

In ASP.NET Core, the role check is one attribute on the method. The ABAC check comes later, because the order must be loaded first. Then `IAuthorizationService` gets the user and the order, and a handler says yes or no. In Azure itself, a role assignment for blobs or queues can have a condition, such as a tag.

I start with RBAC, because it's easy to explain and to audit. The limit of ABAC: after a while, nobody sees quickly who may do what. So each rule gets a test.

*Also asked as: "How do you implement RBAC?" · "How do you implement ABAC?"*

</details>

**What are Key Vault secrets, and what else can Key Vault store?**
<details><summary>Answer</summary>

Three kinds. **Secrets** are strings up to 25 KB: an API key of the payment partner, a connection string. **Keys** encrypt or sign, and the private part doesn't leave the vault. **Certificates** prove a server and include their key. Don't use it as a general settings store or for customer data.

</details>

**How does Key Vault issue and renew a certificate?**
<details><summary>Answer</summary>

You create a policy with the name, lifetime and issuer. With a connected issuer, such as DigiCert or GlobalSign, the vault asks for the certificate and later renews it by itself, for example 30 days before the end.

Other issuers work too, but without automatic renewal. The renewed certificate is a new *version*. Check that your web server really loads it, because this last step is often forgotten.

</details>

**Is a personal access token a good idea for our pipeline?**
<details><summary>Answer</summary>

Only if nothing else works. A PAT (personal access token) belongs to a person. If the person leaves, the pipeline stops, and until then the token has the rights of the person.

For Azure, let GitHub Actions or Azure DevOps sign in with federation, without any stored secret. If a tool only accepts a PAT, give it few rights and a short life. Azure DevOps also stops all *global* PATs on 27 January 2027.

</details>

### Protecting the whole system

**Your application goes live next week. Which security measures do you take?**
<details><summary>Answer</summary>

I go from outside to inside. Edge: HTTPS, web application firewall, request limits. Identity: MFA for staff, short tokens, small roles. Code: input checks, SQL parameters, no secrets, scans. Data: encryption, private access, backups.

Pipeline: reviewed changes, federation, no person deploys by hand. Watching: security logs, alerts and a tested plan. Then I name the biggest remaining risk. This is stronger than a long list.

</details>

**An internal API should be opened for customers outside. What do you change first, and why?**
<details><summary>Answer</summary>

Don't start by opening it to the internet. First check the contract: which fields must customers never see, and does each call check who owns the data? Internal APIs often trust the caller.

Then put API Management in front, with OAuth tokens, a limit for each customer and a version in the address. The backend stays private and accepts only the gateway. Start with one friendly customer and watch the logs. Details in [API Management](#why-apim).

</details>

**How do you secure data at rest and data in transit?**
<details><summary>Answer</summary>

In transit: TLS 1.2 or higher on each hop, also inside. At rest: Azure SQL encrypts new databases by default with TDE, and Storage encrypts too. This protects against stolen disks, but not against a user with read rights.

For very sensitive columns, such as a bank account number, encrypt the field itself. The price: you can't search or sort it easily. Keys live in Key Vault, with a separate role.

</details>

**How do you design a Zero Trust architecture?**
<details><summary>Answer</summary>

Zero Trust means that a place in the network isn't a proof. Each request shows an identity, gets only the rights it needs, and we plan as if somebody is already inside.

In practice: MFA and Conditional Access, managed identities, private endpoints, small network zones and logs that somebody reads. Start with admin accounts, because they do the most damage. More in [Zero Trust](#sec-zero-trust).

</details>

**On AWS: Cognito user pool or identity pool, IAM user or IAM role?**
<details><summary>Answer</summary>

A user pool signs in customers and gives JWTs for your API. An identity pool changes a token into short AWS credentials, for example so that an app can upload directly to S3.

Most APIs need only the user pool. An IAM user can have access keys that work until somebody deletes them. An IAM role has none, only temporary credentials. So programs on EC2, ECS or Lambda get a role, never a key in a file. Staff sign in through IAM Identity Center.

</details>

**How would you secure an AWS-based application?**
<details><summary>Answer</summary>

Seven questions. Who can access what? IAM roles with small rights. Who can reach it? VPC, private subnets, security groups. Who attacks the API? WAF and throttling. Can somebody read the data? KMS and TLS. Where are the passwords? Secrets Manager. Who did what? CloudTrail. Is something suspicious? GuardDuty. And can we recover? Tested backups.

</details>

**What is the difference between SAST and DAST?**
<details><summary>Answer</summary>

SAST reads the source code without running it. It's early and shows the line, but gives many false alarms. DAST attacks the running test system like a visitor. It finds wrong headers and missing checks, but not the line.

Use both: SAST in each pull request, DAST on the test system before a release. Add a scan of your packages, because most code in your app isn't yours.

</details>

## Say it in an interview

**"Why managed identity, and not a secret in Key Vault?"**

"For our order API I'd use a user-assigned managed identity. The need is simple: the API must read the database and one vault. A secret in Key Vault is better than a secret in the settings, but it leaves two problems. The API still needs something to open the vault, and somebody must change the secret.

With a managed identity, Azure owns the credential and I only give roles. The price is that code inside the app can use these rights, so each service gets its own identity.

I'd still use Key Vault for the key of our payment partner, because that partner knows nothing about Entra. And if the API ran in another cloud, I'd use a federated credential."

**"Why a BFF, and not tokens in the browser?"**

"The shop website shows addresses and payment history, so a stolen token hurts. If tokens live in localStorage, one bad script on the page can copy them and use them from another place. With a BFF, the server does the login and keeps the tokens. The browser gets an HttpOnly cookie that scripts can't read.

That doesn't make XSS harmless, because a script can still act while the page is open. But nothing can be taken away. I pay with one more server, a session store and CSRF protection. For a small internal tool, I'd skip the BFF and use the code flow with PKCE and keep the token in memory."

**"A user was dismissed at noon. When do they lose access?"**

"It depends on which token they hold, so I answer in three parts. New sign-ins stop at once when we block the account. Refresh tokens stop when we revoke them. An access token that already exists stays valid until it expires, and Entra ID gives it 60 to 90 minutes by default.

Services with Continuous Access Evaluation, such as Exchange Online, react in near real time. Our own API doesn't get this by itself. If 90 minutes is too long for the refund function, I'd check the user status there, on each request. I wouldn't do it for reading the product list, because it costs a lookup each time."

## Check your understanding

**1. The invoice job runs at night on Container Apps and writes PDFs to Blob Storage. A developer wants to use the storage account key. What do you choose?**
<details><summary>Answer</summary>

A managed identity with the role Storage Blob Data Contributor on this one container. No user is involved, and the job runs on Azure. The account key opens the whole account, and the log wouldn't show which program used it. Then switch off key access for the account.

</details>

**2. A rider app developer wants a login form inside the app that sends name and password to the API. Why do you say no, and what comes instead?**
<details><summary>Answer</summary>

That's the password flow, ROPC. The app sees the password, and MFA doesn't work. Choose authorization code with PKCE in the browser of the phone. The user sees one more screen, but the app never holds a password.

</details>

**3. Each of 11 city managers may see only their own city. Somebody proposes 11 roles. Your choice?**
<details><summary>Answer</summary>

One role, CityManager, plus the attribute city, checked against the order. With roles, each new city means a new role and a new release. I'd use separate roles only if the *tasks* were different, not the data.

</details>

**4. The gateway checks the JWT. The team wants to remove the check from the order API to save time. Do you agree?**
<details><summary>Answer</summary>

No. If somebody reaches the API past the gateway, no check is left. The signature check is local work with cached keys, so it saves very little. The gateway does the rough check. The API checks the token again and decides whether this order belongs to this user. Only the API knows that.

</details>

**5. On AWS, you need a place for a database password that changes every 30 days, and for 200 plain settings. One service or two?**
<details><summary>Answer</summary>

Two. The password goes into Secrets Manager, because it can change the password in the database by itself. The settings go into Parameter Store, because the standard tier holds 10,000 values without extra charge. If a setting must be rolled out slowly, look at AWS AppConfig.

</details>

## Key takeaways

- **Remove secrets first**, then hide the rest. Managed identity on Azure, federation outside, a client secret last.
- OAuth gives **permission**, OIDC gives **identity**. ID token for the app, access token for the API.
- An API checks **signature, issuer, audience and time**, and then the business question: is this your order?
- A signed token can't be called back. Plan for up to **90 minutes**, or build an extra check.
- Tokens of a website belong on the **server**. The browser gets an HttpOnly cookie.
- Key Vault allows **4,000 reads in 10 seconds** for each vault. Keep secrets in memory.

## What next?

- How the gateway checks tokens and limits: [API Management](#why-apim)
- Private endpoints, firewalls and TLS at the edge: [The way in](#why-network)
- Tokens in depth: [Tokens under the hood](#sec-tokens) and [managed identity and secrets](#sec-managed-identity)
- Azure security services with their status: [Security services](#azs-security)
- Many short duels on one page: [The duels](#why-cheatsheet)

## Sources

- Microsoft Learn, [Configurable token lifetimes](https://learn.microsoft.com/en-us/entra/identity-platform/configurable-token-lifetimes): 60 to 90 minutes, 10 minutes to one day, fixed refresh token lifetime
- Microsoft Learn, [Refresh tokens](https://learn.microsoft.com/en-us/entra/identity-platform/refresh-tokens): 90 days, 24 hours for single-page apps, revocation
- Microsoft Learn, [Signing key rollover](https://learn.microsoft.com/en-us/entra/identity-platform/signing-key-rollover): several keys, cache for 24 hours, refresh every hour
- Microsoft Learn, [ID tokens](https://learn.microsoft.com/en-us/entra/identity-platform/id-tokens) and [access tokens](https://learn.microsoft.com/en-us/entra/identity-platform/access-tokens): purpose, audience, who validates
- Microsoft Learn, [Password flow](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth-ropc), [implicit flow](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-implicit-grant-flow) and [on-behalf-of flow](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-on-behalf-of-flow): limits and advice
- Microsoft Learn, [Continuous access evaluation](https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-continuous-access-evaluation): which services react in near real time
- Microsoft Learn, [Best practices for managed identities](https://learn.microsoft.com/en-us/entra/identity/managed-identities-azure-resources/managed-identity-best-practice-recommendations): system-assigned or user-assigned, 24-hour cache
- Microsoft Learn, [Considerations for workload identity federation](https://learn.microsoft.com/en-us/entra/workload-id/workload-identity-federation-considerations): 20 credentials
- Microsoft Learn, [Key Vault service limits](https://learn.microsoft.com/en-us/azure/key-vault/general/service-limits), [about secrets](https://learn.microsoft.com/en-us/azure/key-vault/secrets/about-secrets), [about certificates](https://learn.microsoft.com/en-us/azure/key-vault/certificates/about-certificates) and [soft delete](https://learn.microsoft.com/en-us/azure/key-vault/general/soft-delete-overview): 4,000 in 10 seconds, 25 KB, renewal, deleted vaults
- Microsoft Learn, [Key Vault references](https://learn.microsoft.com/en-us/azure/app-service/app-service-key-vault-references) and [configure an App Service app](https://learn.microsoft.com/en-us/azure/app-service/configure-common): new version within 24 hours, app settings encrypted at rest
- Microsoft Learn, [Azure RBAC limits](https://learn.microsoft.com/en-us/azure/role-based-access-control/troubleshoot-limits), [troubleshooting](https://learn.microsoft.com/en-us/azure/role-based-access-control/troubleshooting) and [Azure ABAC](https://learn.microsoft.com/en-us/azure/role-based-access-control/conditions-overview): 5,000 assignments, 10 minutes, conditions
- Microsoft Learn, [validate-jwt policy](https://learn.microsoft.com/en-us/azure/api-management/validate-jwt-policy): JWKS every hour, clock tolerance 0, code 401
- Microsoft Learn, [Default clock skew in .NET](https://learn.microsoft.com/en-us/dotnet/api/microsoft.identitymodel.tokens.tokenvalidationparameters.defaultclockskew): 300 seconds
- Microsoft Learn, [Azure AD B2C FAQ](https://learn.microsoft.com/en-us/azure/active-directory-b2c/faq): end of sale on 1 May 2025
- Microsoft Learn, [Personal access tokens in Azure DevOps](https://learn.microsoft.com/en-us/azure/devops/organizations/accounts/use-personal-access-tokens-to-authenticate): advice and the end of global PATs
- Microsoft Learn, [Transparent data encryption](https://learn.microsoft.com/en-us/azure/azure-sql/database/transparent-data-encryption-tde-overview) and [TLS with Application Gateway](https://learn.microsoft.com/en-us/azure/application-gateway/ssl-overview): encryption at rest and on the way
- IETF, [RFC 9700, OAuth 2.0 security](https://datatracker.ietf.org/doc/html/rfc9700) and [RFC 10017, OAuth for browser-based apps](https://www.rfc-editor.org/rfc/rfc10017.html): PKCE, no password flow, the BFF pattern
- AWS, [Parameter Store](https://docs.aws.amazon.com/systems-manager/latest/userguide/systems-manager-parameter-store.html) and [Secrets Manager quotas](https://docs.aws.amazon.com/secretsmanager/latest/userguide/reference_limits.html): sizes, rotation, cost shape
- AWS, [What is Amazon Cognito](https://docs.aws.amazon.com/cognito/latest/developerguide/what-is-amazon-cognito.html), [IAM roles](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_use.html) and [KMS](https://docs.aws.amazon.com/kms/latest/developerguide/overview.html): user pools and identity pools, role sessions, keys
- AWS, [What is IAM Identity Center](https://docs.aws.amazon.com/singlesignon/latest/userguide/what-is.html): own users or an existing identity provider, access to AWS accounts
