---
title: Build the ground before the houses
topic: Azure and .NET
level: Architect
minutes: 30
interviewer: Ritu
role: Platform engineer
read: az-hierarchy-alz, az-governance-policy, az-hub-spoke, az-private-endpoints-dns, ea-governance
summary: Landing zones, hub and spoke networks, private endpoints and Azure Policy, for a company where many teams share one cloud.
---

## Intro

Hi, I am Ritu, and I lead the platform team. We have forty product teams in Azure, and each one built things in its own way. I want to hear how you would bring order without making everybody slow.

## Q1 · Our finance director asks, what is a landing zone and why should I pay for it? What do you tell her?

seconds: 90

### Points

- Explains it with a simple picture, without technical words
- Says it gives network, identity, security and cost rules ready made
- Separates platform subscriptions from application subscriptions
- Gives a business result, such as faster start or fewer audit problems
- Says it can start small and grow

### Good answer

I would tell her this. Think of new land for houses. Before the first house, you build roads, water, electricity and safety rules. Every family then builds its own house, but nobody builds a private road.

A landing zone is the same for our cloud. A new team gets a ready subscription. The network, sign-in, security rules, logs and cost labels are already there.

We keep two parts separate. The platform team owns the shared part, with the network and the central logs. Each product team owns its own application subscription, so it can move fast and we can see its cost.

What does the company get? A new project can start in days and not wait weeks for approvals. The auditor sees the same rules everywhere. And each bill has an owner.

We don't need to buy everything on the first day. I would start with a small base, move two teams, learn, and then grow.

### Many people say
"It's a set of management groups, subscriptions, policies and a hub network, as Microsoft recommends." All of this is correct. But for a finance director, these are four new words and no reason to pay. "Microsoft recommends it" only tells her that others do it. She wants to know what gets cheaper, faster or safer for us.

### Follow-up

Why one subscription for each application and not one big subscription for all?

### Follow-up answer

A subscription is a clear border. It has its own access rights, its own policies, its own bill and its own limits. If one team uses up a quota or makes a mistake with rights, the others are safe. We group subscriptions with management groups, so the common rules are still written only once.

## Q2 · Explain a hub and spoke network to me with words only. What is in the hub, what is in a spoke, and how do two spokes talk?

seconds: 120

### Points

- Hub holds shared things like firewall, gateway and DNS
- Each application lives in its own spoke network
- Spokes connect to the hub with peering
- Says peering does not pass traffic on to another spoke
- Uses routes through the firewall for spoke to spoke traffic
- Plans address ranges early so they do not overlap

### Good answer

The hub is one central virtual network. It holds the things that everybody shares: the firewall, the VPN or ExpressRoute gateway to our offices, and the DNS service.

Each application lives in its own network. We call it a spoke. Every spoke has a peering, a direct link, to the hub.

Now the important part. Peering does not pass traffic on. If spoke A and spoke B are both connected to the hub, they still can't talk to each other. I add a route table in each spoke that sends this traffic to the firewall in the hub. The firewall checks the rule and passes it to the other spoke. So all traffic between teams goes through one control point, and we have one log.

I also plan the address ranges at the start. Two networks with overlapping ranges can't be peered, and it is painful to change addresses later. This includes the ranges in our offices.

### Many people say
"The hub is in the middle, and the spokes talk to each other through it." The picture is right, so many people stop here. But peering alone doesn't do this. Later, a team finds that it doesn't work and connects two spokes directly. Then this traffic doesn't go through the firewall, and the central log doesn't show it.

### Follow-up

When would you use Virtual WAN and not your own hub?

### Follow-up answer

When we have many regions and many branch offices. With Virtual WAN, Microsoft manages the hub and the routing between hubs. I lose some control over the hub, but I have less routing to maintain. For one region and a few spokes, my own hub is simpler and easier to change.

## Q3 · You want every team to follow the company rules, but they still need to work fast. How do you use Azure Policy?

seconds: 120

### Points

- Starts in audit mode to see what would break
- Blocks only the few rules that really matter
- Lets policy repair simple things automatically, such as log settings
- Assigns rules at management group level, from code in Git
- Gives exemptions with an owner and an end date

### Good answer

I never start with blocking. First I assign the policy in audit mode. It changes nothing, it only shows which resources break the rule. If four hundred resources fail, I talk to the teams before I do more.

Then I block only a few things that are really dangerous or hard to repair. For example, a database open to the internet, or a resource in a region we may not use.

For smaller things, I let policy do the work. With a deploy-if-not-exists policy, a new resource gets its diagnostic settings automatically. The team does nothing. Old resources need a remediation task.

I assign the policies at management group level, so new subscriptions get them on the first day. The policies are code in Git, with review and a test environment, like any other software.

Sometimes a team has a good reason to break a rule. Then it gets an exemption with an owner, a reason and an end date.

### Many people say
"We set all policies to deny, then nobody can break the rules." It looks safe. But teams can't release any more, and they ask for exemptions for everything. Deny also stops only new or changed resources. The old ones stay as they are, and somebody still needs a plan for them.

### Follow-up

A policy blocked a deployment on Friday evening, and the team is angry. What do you change?

### Follow-up answer

They should not discover it at the last step. I add a check in the pull request, so the team sees the problem early, in its own pipeline. I also write a clear message in the policy: what is wrong, how to repair it, and whom to ask. Then I check if the rule itself is right.

## Q4 · A team created a private endpoint for its storage account. The app in Azure works, but people in the office, connected by VPN, can't reach it. How do you find the problem?

seconds: 150

### Points

- Suspects DNS first and checks the name from an office computer
- Expects a private address, and a public address shows the problem
- Checks that the private DNS zone is linked to the right network
- Knows the office DNS can't ask the Azure DNS address directly
- Forwards the names to a DNS resolver in the hub
- Then checks routes and firewall for the private address

### Good answer

The app in Azure works, so the endpoint itself is good. My first idea is DNS.

I ask somebody in the office to look up the storage name. We want a private address. If the answer is a public address, the office does not know about our private DNS zone.

Why does it work in Azure? Because the private zone is linked to the network that the app uses for DNS. I check that link. The office computers ask the office DNS server, and that server knows nothing about the Azure zone. It also can't ask the special Azure DNS address, because this address works only from inside an Azure network.

So I put an Azure DNS Private Resolver in the hub, with an inbound endpoint. On the office DNS server, I add a conditional forwarder. It sends these storage names to the resolver.

If the name gives the private address and it still fails, I check the VPN route and the firewall rules to that address.

### Many people say
"It's probably the firewall, so I ask the network team to open the port." It can be the firewall, and I'd check it later. But an open port doesn't help if the office computer goes to the wrong address. One name lookup takes a minute and shows which of the two it is.

### Follow-up

How do you stop this problem for the next hundred private endpoints?

### Follow-up answer

I keep one set of private DNS zones in the hub, owned by the platform team. A policy adds the DNS record automatically when a team creates a private endpoint. The office forwards the names to the hub one time. Teams should not create their own copy of the same zone, because two copies give different answers.

## Q5 · We gave our database a private endpoint last week. So now nobody can reach it from the internet, correct?

seconds: 60

### Points

- Says no, the private endpoint only adds a private way in
- Public access must be switched off as a separate step
- Tests the public name from outside the network
- Checks that nobody still uses the public way before closing it
- Says users still need identity and rights on the private way

### Good answer

Not automatically. The private endpoint adds a new private door. It does not close the old public door. For most services, public network access is a separate setting, and we must switch it off ourselves. Until then, the firewall rules of the database decide who can come in.

So I would check three things. First, what does the public access setting say? Second, I try to connect from a computer outside our network. It must fail. Third, before I close the public door, I look at the connection logs. Maybe a report tool or a partner still uses it, and I don't want to break their work.

Also, a private network is not permission. Every user and app still needs a proper identity with only the rights it needs. If one computer inside our network is attacked, the database must still say no.

Then I add a policy, so the public door stays closed for new databases.

### Many people say
"Yes, because the database has a private IP address now, and the traffic stays in the Microsoft network." This is right for everybody who uses the new address. The question was about all the others. The danger is that everything works after the change, so nobody has a reason to look again.

### Follow-up

Can a network security group control who reaches the private endpoint?

### Follow-up answer

Yes, but check one setting. On the subnet, network policies for private endpoints must be enabled. If they are off, the security group rules do not apply to the private endpoint. Many people write the rule and think it works. So I always test it from a computer that should be blocked.

## Tips

- Draw with words: first the hub, then the spokes, then the way one request travels.
- With private endpoints, say DNS early. Interviewers wait for this word.
- For every rule, say how a team gets help or an exemption. An architect also makes work easy for others.
