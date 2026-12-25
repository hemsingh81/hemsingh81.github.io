LabFilm.kit("why-aws", `
# why-aws | 🚣 | 1,000 little boats, / 200 people still wave
@title 🚣 👋 ⛴️
- Everybody gets a little boat. Lovely, until the last boat is gone. {hop 1}
@scene office | Rohan, has an interview ; Kavita, architect
- Rohan has an interview about AWS. He plans the shop. {table 💻📝}
Rohan: It runs on EC2. Those are rented servers. {sign 🖥️ EC2: rented servers}
Kavita: Who repairs them on Sunday night? {look rohan}
Rohan: Then Lambda! It only runs my code. {sign ⚡ Lambda: only my code}
Kavita: In our sale, 6,000 requests come every second. Does it fit? {look kavita}
@bars Copies of the code at once | Normal limit = 1000 = 1,000 | +The sale needs = 1200 = 1,200
- Lambda normally runs up to 1,000 copies together. {hot 1}
- The sale needs 1,200. {show 2} {shake 2}
- So some customers see an error, in the best 20 minutes of the year. {sign ❌ Error}
@stall
p: One boat for each person? Take a ferry! It carries many. {table 🚣⛴️}
r: That's a container, a box with your program. One copy serves many customers. {sign ⛴️ One copy, many customers}
@decide Busy all day, and a big sale | 🛒
- Now you. The shop is busy all day, and nobody wants to repair servers. Where does it run?
A On Lambda = In the sale, you're over the normal limit. B is better: one container serves many.
B* In containers on Fargate = Good choice! One copy serves many customers, and AWS looks after the servers.
C On EC2 servers = It works, but your team repairs them at night. B is better: AWS does that.
@map a 👥 Customers > b 🚦 Balancer > c 📦 Copy 1 ; b > +d 📦 Copy 2 ; b > +e 📦 Copy 3
- The balancer sends each customer to a healthy copy. {a>b} {b>c}
- Before the sale, we start more. {show d e} {b>d} {b>e}
- Lambda is still good for short jobs, like small photo previews. {rule First the problem and the number, | then the name.}
@scene office | Rohan, has an interview ; Kavita, architect
Kavita: So, why not Lambda? {look kavita}
Rohan: We need 1,200, and the limit is 1,000. For a quiet shop, I'd take it. {sign 🔢 One number decides}
Kavita: Now I believe you. {hop kavita}
@lesson 🚣 | What's the problem? | What's the number? | Then choose your boat
r: Start with the problem, and find the number.
j: And say what would change your mind.
p: For one fisherman, the little boat is perfect. {hop thing}
- On the page, eight steps help you design any system on AWS.
`);
