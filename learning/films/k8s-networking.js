LabFilm.kit("k8s-networking", `
# k8s-networking | 🛏️ | A house number / for every bed
@title 🏠 🛏️ 🔢
- One house, one number. But this man wants a number for every bed. {hop 2}
@stall
r: One night, new pods had to wait. A pod is one running copy of an app. {sign 02:07 ⏳ Pods are waiting}
j: Then all the machines were full!
r: No, they were half empty. But the addresses were gone. {sign 2 of 256 addresses are free}
j: Who needs 256 addresses, with only 8 machines?
p: A man in my street gave each bed its own house number. Now the street has no numbers left! {table 🏠🛏️}
@map a 🏢 Network > b 🖥️ Machine > c 🛏️ 30 places
- It was the same here. Each machine took 31 addresses. {a>b 31} {num 31 | addresses for one machine}
- One for itself, and 30 for pods. Even for pods that weren't there! {b>c 30} {hot c}
- So 8 machines took 248. The next machine got nothing. {num 248 | taken by 8 machines} {no a}
@map a 🏢 Network > b 🖥️ Machine > c 📦 Pod ; b > d 📦 Pod
- The better plan is called overlay. Only the machine gets a real address. {a>b 1 address}
- Inside, the pods have their own numbers, like rooms in a hotel. {b>c room 1} {b>d room 2}
- So the street has enough numbers again. {rule Real addresses for machines, | room numbers for pods.}
@decide A new cluster, a small network | 🏢
- Now you. You plan a new group of machines. Who gets a real address?
A Every pod = Then they're soon gone, for pods that don't even run. B is better: only the machines.
B* Only the machines = Good choice! You can add many pods, and use few addresses.
C We'll see when they're gone = Then it's 2 at night, and nothing can grow. B is better: plan it now.
@compare ✅ Overlay | 🧾 It costs
- Many pods need only a few addresses. And there's room for updates. {left Few addresses} {left Room for updates}
- But nobody outside can call a pod directly. And the inside numbers need a plan, too. {right No direct way to a pod} {right Plan the numbers}
@lesson 🏠 | Count your addresses, too. | Real ones only for machines. | One house, one number
r: Not only power can run out. Count your addresses, too.
j: Real addresses for machines, room numbers for pods.
p: My bed has no number. But I find it every night! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
