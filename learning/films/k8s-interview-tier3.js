LabFilm.kit("k8s-interview-tier3", `
# k8s-interview-tier3 | 🛟 | The lifeguard / who can't go home
@title 🌙 🛟
- It's night. The pool is empty. And the lifeguard still sits there. Why? {hop 2}
@scene control night | Kiran, on-call lead ; Kavita, architect
Kiran: The upgrade stands still. For 40 minutes, at the same machine. {sign ⏳ 40 minutes}
Kiran: One search program must leave it. And a rule says no. {table 💻📜}
Kiran: I can delete the rule. It's one command. {look kiran}
- Her finger is already on the key. {dark}
Kavita: What does the rule protect? {dark off} {look kavita}
@stall
p: At our pool, one lifeguard must always be there. {table 🏊🛟}
j: That's a good rule.
p: We have one lifeguard. When does he go home?
@map u 🔧 Upgrade > r 📜 Rule > s 🔎 Search
- The upgrade asks: may this program go? {u>r may it go?}
- The rule says: one must always run. And there is only one. {r>u no} {num 1 | copy, and it must stay}
- So the upgrade asks again. And again. {u>r please?} {shake u}
- But if the machine breaks, nobody asks the rule. The search is gone. {no s} {sign It didn't protect anything}
@decide The night ends at 06:00, and the upgrade waits | ⏰
- Now you. Your finger is on the key. What do you do?
A* Start a second copy = Good choice! One can go now, and one stays. The rule says yes by itself.
B Delete this rule = Then the only copy leaves, and the search is away for a while. A is better: start a second copy.
C Delete all the rules = Then too many programs can leave together. That's the next trouble. A is better: start a second copy.
@scene control night | Kiran, on-call lead ; Kavita, architect
- A second search program starts. Then the first one leaves. {sign 🔎 Two copies}
Kiran: It moves! {hop kiran}
Kavita: The second copy costs something, every day. {table 🧾}
Kiran: This night costs more. We write it into the template. {rule Always two copies, | so that one can go.}
@lesson 🛟 | Ask what the rule protects. | Two copies, so that one can go. | Now he can go home
r: The rule wasn't bad. It came from a program with three copies.
j: So I ask what it protects, before I press the key.
p: Our pool has two lifeguards now. The first one slept for two days! {hop thing}
- On the page, a team says: our service can only run once.
`);
