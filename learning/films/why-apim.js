LabFilm.kit("why-apim", `
# why-apim | 🏊 | Three cousins, / one swimming card
@title 🏊 🎫
- Three cousins share one swimming card. One jumps on everybody's head. Who goes home? {hop 1}
@scene office night | Suresh, on call ; Rohan, junior developer
- Saturday evening. The mango shop is slow. {table 💻📟}
Suresh: The database is at 95 percent! Who is doing this? {sign 📈 900 requests a second}
Rohan: One of our three partners. But they all use the same key. {hop rohan}
Suresh: Then block the key! {look suresh}
Rohan: Then the hotels get no breakfast tomorrow. {dark}
@map a 🍳 Cooking app > k 🔑 One key > o 🧾 Order API ; b 🏨 Hotels > k ; c 🏢 Offices > k
- Three partners, but the shop sees only one key. {hot k}
- Block it, and all three are out. {cut k>o} {no a b c}
@stall
p: Why one card? Give each cousin his own! {table 🎫🎫🎫}
p: Then the jumper sits down, and the other two swim. {sign 🪑🏊🏊}
@decide Each partner needs a name and a limit | 🎫
- Now you. An Application Gateway already stands in front. What do you do?
A Use the Application Gateway = It moves web traffic and stops attacks. But it doesn't know what a partner is. B is better: API Management.
B* Add API Management = Good choice! It knows each caller, and it has a limit and a switch for each one.
C Build it into every API = That's two days of work, and then five more APIs. B is better: write the rules once, in API Management.
@compare 🛡️ App Gateway | 🎫 API Management
- One counts addresses. But our noisy partner has about fifty of them. {left Addresses} {left Web attacks}
- The other one counts callers. {right A name} {right A limit} {right A switch}
@scene office night | Suresh, on call ; Rohan, junior developer
Suresh: The cooking app is too fast again. {table 💻📟}
Rohan: It gets a 429. That means: slow down, please. {sign 🍳 429: slow down}
Suresh: And what do we pay? {look suresh}
Rohan: One more stop for each call, and rules that we must test. {rule Web traffic has addresses, | partners have names.}
@lesson 🏊 | Many partners call your APIs? | Give each one a name and a limit. | One cousin sits, two swim
r: Many partners call your APIs? Then you need API Management.
j: Each one gets a name, a limit and a switch.
p: And the jumper? He sells the ice cream now! {hop thing}
- On the page, you put the rules in the right order. The order is security.
`);
