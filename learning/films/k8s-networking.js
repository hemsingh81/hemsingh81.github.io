LabFilm.kit("k8s-networking", `
# k8s-networking | 🛏️ | A house number / for every bed
@title 🏠 🛏️ 🔢
- One house, one number. But this man wants a number for every bed. {hop 2}
@scene home night | Kiran, SRE
- Saturday, 02:07. New work is waiting, and nothing starts. {table 💻} {sign ⏳ Waiting}
Kiran: Waiting for what? The machines are half empty! {look kiran}
- At five, the warehouse packs the first orders. {sign 📦 Packing starts at 05:00}
Kiran: Manoj? Are you awake? I have a riddle for you. {hop kiran}
@bars 256 addresses, and who has them | Machines = 248 = 248 | +Free = 2 = 2
- Manoj doesn't look at the machines. He counts their addresses. {hot 1}
- Two are left. {show 2} {hot 2}
- And the next machine asks for 31. {sign 🖥️ I need 31!}
@map a 🏢 Network > b 🖥️ Machine > c 🛏️ 30 places
- One is for the machine. Thirty are for pods, the running copies of our apps. {a>b 31} {b>c 30}
- Even for pods that nobody has started! {hot c} {num 109 | numbers for nobody}
@stall
j: Then we need a longer street!
p: My neighbour gave every bed a house number. Now he's buying more beds! {table 🏠🛏️}
@decide A new street, a new plan | 🏢
- Now you. You plan the next network. Who gets a real address?
A Every pod = Then they're soon gone, for pods that don't even run. B is better: only the machines.
B* Only the machines = Good choice! Many pods can come, and the street stays half empty.
C We'll see when they're gone = Then the phone rings at two again. B is better: plan it now.
@map a 🏢 Network > b 🖥️ Machine > c 📦 Pod ; b > d 📦 Pod
- The machine gets one real address. {a>b 1 address}
- Inside, pods get room numbers, like in a hotel. {b>c room 1} {b>d room 2}
- From outside, nobody can call a room directly. {rule Real addresses for machines, | room numbers for pods.}
@scene office | Manoj, network engineer ; Kiran, SRE
Kiran: And how many are left this time?
Manoj: We plan for 104, and we have 1,019. {sign 104 of 1,019}
@lesson 🏠 | Power isn't the only limit. | Count your addresses, too. | One house, one number
r: A cluster can be half empty, and still full.
j: So I count the addresses, too.
p: My bed has no number. I find it every night! {hop thing}
- On the page, Manoj finds something else that night: a wait of just over five seconds.
`);
