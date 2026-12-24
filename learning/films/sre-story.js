LabFilm.kit("sre-story", `
# sre-story | 🏪 | The lights are on, / the door is stuck
@title 🏪 🚪
- The lights are on. The music plays. But nobody can open the door! {shake 2}
@scene office night | Raju, fashion shop
- Two minutes to three. A shop calls PulsePay, the company behind its payments. {sign ☎️ 02:58}
Raju: Our big sale is running, and people can't pay!
- The support agent looks at the screens. Everything is green. {sign 🟢 All green}
Raju: Green? We're losing sales every minute!
@time 02:47 🛒 It fails | +02:58 ☎️ The call | +03:32 ✅ It works
- The first payments failed at 02:47. Nobody at PulsePay noticed. {hot 1}
- The first one who noticed was a customer. {show 2} {1>2 11 min}
- In the end, it took 45 minutes. {show 3} {hot 3}
@scene home | Kavya, status page
- Breakfast. Kavya writes the public page that says if all is well. {table 🍳📱} {sign 🟢 All is fine}
Kavya: A shop writes that we were down last night. {shake kavya}
Kavya: And my page said "all is fine". The whole time. {dark}
@stall
r: Every computer was on, and calm. That's what they measured. {sign 🖥️ On and calm}
p: Lights on, music on. Did nobody try the door? {table 🏪🚪}
@decide One number for the big screen | 📺
- Now you. The wall has room for one big number. Which one?
A How busy the computers are = That night, they were calm. B is better: count the payments that succeed.
B* Payments that succeed = Good choice! When shoppers can't pay, you see it at once.
C How many computers run = All of them were running. B is better: count the payments that succeed.
@scene office night | Raju, fashion shop
- Month eight. Payments are slow again, and Raju takes the phone. {table ☎️}
- But Kavya's message is already there. {sign 📣 We see it. We're on it.}
Raju: They told me before I could ask! {hop raju}
- Now PulsePay watches the payments, too. {rule Measure what customers feel, | not what machines feel.}
@lesson 🏪 | Green can be wrong. | Count what customers can do. | Try the door yourself
r: Green lights can be wrong.
j: So I count the people who get through the door.
p: Lights on, music on. No wonder it was so quiet in there! {hop thing}
- On the page, you meet everybody who was awake that night.
`);
