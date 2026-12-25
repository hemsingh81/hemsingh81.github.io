---
title: Four doors, and which one do you open?
topic: Architecture
level: Architect
minutes: 25
interviewer: Manoj
role: Network engineer
read: why-network, why-apim
summary: Front Door, Application Gateway, Load Balancer or an API gateway. They all spread traffic, but each one answers a different question.
---

## Intro

Hi, I am Manoj, and I build networks. These four names are mixed up in half of the interviews that I do. I will describe a company, you choose the door, and then I will try to take it away from you.

## Q1 · A hospital has a portal for its own staff. All of them work in one city and reach it over the private company network. The plan shows Azure Front Door in front. Would you keep it?

seconds: 90

### Points

- Front Door is a door on the public internet
- The staff come over a private network in one city
- Chooses Application Gateway inside the own network
- It also has a firewall for web requests
- Front Door helps with far users or several regions

### Good answer

No, I'd change it. Front Door is made for people who come over the internet, from many places. Its entrances are spread over the world, and it can choose between regions.

This portal is the opposite. Everybody is in one city, on a private line, and there is one region. With Front Door, the staff would first go out to the internet to get into our own house. And the portal would need a public address that it doesn't need today.

I choose Application Gateway. It stands inside our own virtual network and can have a private address. It reads the web request, so it can send different paths to different servers. It also has a firewall for web attacks. That is useful, because an infected computer can be inside too.

What do I pay? It lives in one region. If this region is gone, the door is gone as well. For the hospital, I'd ask how long the staff can work on paper, and then decide about a second region.

### Many people say

"Front Door is newer and faster, so I keep it." It makes long ways shorter, that is its trick. In one city, there is no long way. A service can be excellent and still have nothing to do in this house.

### Follow-up

Next year, patients from the whole country will open their results at home, and there will be a second region. Which door do you choose now?

### Follow-up answer

For the patients, Front Door. They come from the internet, from everywhere, and it can move them to the second region when the first one fails. The staff can keep the private way through Application Gateway. So we have two doors, and each has its own visitors. But I must close the direct public way to the servers, or somebody walks around Front Door.

## Q2 · A games studio runs game servers in two regions. The players connect with their own protocol, not with HTTP. The lead says, "We have players in the whole world, so we take Front Door." Do you agree?

seconds: 120

### Points

- Front Door understands only web traffic, HTTP and HTTPS
- The own protocol needs a door on layer four or DNS
- Traffic Manager sends players to a near, healthy region by name
- Load Balancer spreads the connections inside a region
- Players keep the old address for some time after a failure

### Good answer

The thought "worldwide" is right, but Front Door reads only web requests. The game speaks its own language over TCP or UDP. Front Door can't do anything with it.

So I build it from two parts. Traffic Manager works with names. The game asks, "Where is the server?", and gets the address of the nearest healthy region. Then the player connects directly. The protocol doesn't matter, because Traffic Manager never sees the traffic. In each region, an Azure Load Balancer spreads the connections over the machines. It looks only at addresses and ports, so it takes any protocol.

There is a price. When a region fails, some players still have the old address in memory, for some minutes. So the game itself should ask again after a lost connection. We write the game, so we can do that.

Azure also has a global version of the Load Balancer. I'd compare both before I decide.

### Many people say

"Then Application Gateway, that is for each region." It also works mainly with web requests and reads what is inside. First ask which language the traffic speaks. This one question takes away half of the candidates before we talk about functions or prices.

### Follow-up

The studio also has a website with news, pictures and the ranking list. Is Front Door wrong here as well?

### Follow-up answer

No, here it is right. This is normal web traffic, with many pictures and visitors everywhere. Front Door keeps the pictures near the players and protects the page with a firewall. The ranking can also stay in its cache for some seconds. So the studio has two doors, one for the game and one for the website. The traffic is different, so that is fine.

## Q3 · Our website runs on four virtual machines behind an Azure Load Balancer. A colleague wants Application Gateway. The finance team asks, "Why pay more? The Load Balancer also sends web pages." What is your answer?

seconds: 120

### Points

- The Load Balancer sees addresses and ports, not the page
- It can't choose a server by path or stop web attacks
- A sick application can look healthy when only the port is checked
- Application Gateway ends encryption in one place
- If none of this is needed, the cheap one is enough

### Good answer

Finance is right about one thing: the Load Balancer does deliver web pages. But it works like a post office that reads only the envelope. Application Gateway opens the letter.

That gives us three things. It can stop a request that contains an attack on the database. The Load Balancer lets it through, because the envelope looks fine. It can send pictures to one group of machines and the payment to another. And we keep the certificate in one place, not on four machines.

There is also a trap that we may already have. If the Load Balancer only checks the port, a broken application still looks healthy. The port is open, but each page is an error. Then every fourth visitor gets it. A check on a real address of the site repairs this, and the Load Balancer can do that too.

So my answer to finance: we pay for the protection. If this were an internal tool with one path, I'd stay with the cheap one.

### Many people say

"Layer seven is better than layer four." These are floors in a building, not grades in school. The upper floor sees more, and it needs more work for each request. For a database or a mail server, the lower floor is exactly right.

### Follow-up

The customer is now a bank. Its rule says: nobody on the way may open the encryption, only our own server. Does Application Gateway still help you?

### Follow-up answer

Then the letter must stay closed, and Application Gateway loses its main advantage. The Load Balancer passes the encrypted bytes on without looking. The price is real: no firewall can read the requests before they arrive. So the protection must be on the servers themselves. I'd ask the bank if they know this. Sometimes they then allow it to be opened and encrypted again.

## Q4 · After months of work, all our traffic goes through Front Door with a firewall. Then we see an attack in the logs of our servers, and Front Door has never seen these requests. What happened, and how do you close it for good?

seconds: 120

### Points

- The servers still have a public address of their own
- The attacker calls the servers directly, around the door
- Best: no public access, Front Door comes over Private Link
- Or allows only Front Door and checks our own profile number
- Tests the direct way regularly and expects a refusal

### Good answer

We built a strong front door and left the back door open. Our servers still have their own public address. Somebody found it, and now they talk to the servers directly. Our firewall never sees them.

Today, I look at which addresses the servers accept, and allow only traffic from Front Door.

But this isn't enough. The addresses of Front Door are used by all its customers. An attacker can make a Front Door of their own and point it at our server. Then the traffic comes from the right addresses. So our server must also check a header with the number of our own profile, and refuse all others.

The best solution is to have no public address at all. Front Door Premium can reach the servers over a private connection. Then there is nothing to find.

Then I add a small test. Every day, a program calls the old address from outside and expects no answer. If somebody opens the door again next year, we know it on the same day.

### Many people say

"We change the address of the servers, nobody knows the new one." It will be found again. Programs search all public addresses, all day. A secret address isn't a lock. It only gives us some quiet weeks.

### Follow-up

One old server stands in the data centre of another company. It can't have a private connection to Azure, and it isn't allowed to change. How do you protect this one?

### Follow-up answer

Then I need the second-best way. Their firewall allows only the published addresses of Front Door. The check of our profile number must happen before the old server, for example in a small proxy next to it. If even this isn't possible, I'd build a tunnel to this data centre and call the server from inside.

## Q5 · I show you a drawing. The request goes through Front Door, then Application Gateway, then API Management, then a Load Balancer, and then it reaches our one web app. "Each of them has a job," says the architect. Which ones do you take away?

seconds: 150

### Points

- Asks each box: what breaks if you are gone?
- Two web firewalls in a row bring double work
- API Management needs partners or many APIs as a reason
- App Service or Container Apps already spread the load themselves
- Keeps Front Door, and names what could bring the others back

### Good answer

I ask each box the same question: what stops working tomorrow, if you are gone?

Front Door: the protection at the edge, the cache for pictures, the way to a second region. For a public website, I'd keep it.

Application Gateway: also a firewall, also reads the request. With one web app, it repeats the work of Front Door. Two sets of rules means that a customer is blocked, and we search in two places. I take it away.

API Management: who calls our API? If it is only our own website, nobody needs keys or limits for partners. Away, until the first partner comes.

Load Balancer: if our app runs in App Service or Container Apps, the platform spreads the requests already. Nobody has to draw this box. Away.

So one door is left. Each stop that I removed was a bill, a release, a certificate and a few milliseconds.

But I listen to the architect first. Maybe there is a rule that I don't know.

### Many people say

"More layers mean more security." This is true for different layers: the edge, the identity, the data. Two boxes that check the same thing are only one layer, paid twice. And every box is one more thing with a wrong setting.

### Follow-up

The architect answers: "Our business partners must show their own certificate. The rule says that we check it inside our own network, not at the edge." Which box comes back?

### Follow-up answer

Then Application Gateway has a real job, because it stands in our network and can check client certificates. For this group of partners, I'd even send the traffic directly to it, not first through Front Door. If the encryption is opened at the edge, the certificate check has already lost its place. The normal customers keep the short way through Front Door.

## Tips

- First ask which language the traffic speaks: web or something else.
- Ask each box what breaks if it is gone. Say it aloud.
- Always check if there is a way around your door.
