LabFilm.kit("why-network", `
# why-network | 🎂 | Family only, please! / The whole town walks in
@title 🎂 🚪
- The sign says: family only. But here, everybody is somebody's cousin. {hop 2}
@scene office | Shweta, security ; Rohan, junior developer
- Shweta rented this small computer five minutes ago. With a private account. {table 💻}
Rohan: Wait. That's the login of our orders database! {sign 🔓 Password, please}
Shweta: Yes. On a machine that isn't ours. {hop shweta}
Rohan: But I only allowed our office, and Azure services! {shake rohan}
Shweta: Whose Azure services, Rohan? {dark}
@map a 🏢 Our app > d 🗄️ Orders ; s 👤 A stranger > d
- The switch says: Allow Azure services. Our app needs it. {a>d order}
- But it means all customers of Azure. {s>d hello} {hot s}
- Now only the password stops them. {shake d} {sign 🔑 One last lock}
@scene office | Rohan, junior developer ; Ritu, platform engineer
Rohan: Firewall, gateway, load balancer. Let's take all of them! {table 📦📦📦}
Ritu: And at night, I search in six logs? {look ritu}
@decide Only our app may reach the database | 🗄️
- Now you. Which one do you take, and why not the others?
A Open it for one subnet = A service endpoint does that, and it's free. But the database keeps its public address. C is better: a private endpoint.
B Take all the boxes = Then each request passes six boxes, and the public door is still there. C is better: a private endpoint.
C* Take a private endpoint = Good choice! The database gets an address inside our own network. Then we can close the public door.
@stall
p: My brother and I built a door between our kitchens. {table 🚪🍛}
p: But the street door was still open. The whole town came to dinner! {sign 👪👪👪 Hello, uncle!}
@map a 🏢 Our app > p 🚪 Private door > d 🗄️ Orders ; s 👤 A stranger > q 🌐 Public door > d
- The new door works. It costs a little each hour, and it needs correct names. {a>p order} {p>d order}
- But Azure doesn't close the old one. You must do it. {s>q hello} {hot q}
- Click. {cut q>d} {no q}
- Now the stranger doesn't even see the login. {rule Open the private door, | then close the public one.}
@lesson 🎂 | A list at the door is not enough. | Private door in, public door closed. | Dinner is for the family
r: A rule at a public door is not enough. One mistake opens it.
j: So we take a private door, and close the public one.
p: Now dinner is quiet. I almost miss the town! {hop thing}
- On the page, you draw one order, from the phone to the database.
`);
