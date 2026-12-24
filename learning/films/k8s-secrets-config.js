LabFilm.kit("k8s-secrets-config", `
# k8s-secrets-config | 🪞 | The secret / in mirror writing
@title 🪞 🚶
- Tuesday, 11:30. Sanjay reads one line on his screen, and stands up. {hop 2}
@scene office | Sanjay, security engineer ; Ritu, platform lead
- He could send a message. He walks twenty metres to her desk. {look sanjay}
Sanjay: Don't panic. How fast can checkout take a new payment key? {sign 🔑 A new payment key?}
Ritu: The guide doesn't say. {table 📖}
Ritu: Nobody has ever changed it. {look ritu}
@stall
r: The key was in the shared files for seven months. In very strange letters. {sign 📁 Seven months}
j: Strange letters? Then it was encrypted!
p: My daughter writes in mirror writing. I hold it to a mirror, and I read it. {table 🪞📝}
@map k 🔑 Key > b 🔤 Base64 > g 📁 Files > r 👀 Reader
- Kubernetes writes a secret in base64. It's only another way to write text. {k>b abc} {b>g YWJj}
- Everybody who opens the file can turn it back. {g>r YWJj} {no b}
- Sanjay checks the old files too. It isn't one key. {num 27 | secrets in the old files}
@decide A real key was in the shared files | 🔑
- Now you. Many people could read this key. What do you do first?
A* Make a new key = Good choice! The old key stops working. It doesn't matter who has a copy.
B Delete the file = The old versions still have it, and so do the copies. A is better: make a new key.
C Ask everybody to forget it = They're nice people, but copies don't forget. A is better: make a new key.
@place 1 | 🪪 No password | +🔐 Key Vault | +📖 Read again
- For 15 of them, the best password is none. Azure knows the app itself. {ok 1}
- The others move to Key Vault, a locked store. {show 2} {ok 2}
- And the app must read a new key, or it uses the old one. {show 3} {ok 3}
@scene office | Sanjay, security engineer ; Ritu, platform lead
- Weeks later, Ritu gets a message from Sanjay. {table 💬}
Ritu: You sent a message? Then it isn't serious. {hop ritu}
Sanjay: Only a new payment key. The guide knows how. {rule Strange letters | are not a lock.}
@lesson 🪞 | Base64 hides nothing. | The best password doesn't exist. | First a new key, then questions
r: Base64 hides nothing. Everybody can turn it back.
j: So remove passwords first, and lock up the few that stay.
p: My daughter has a diary with a real lock now! {hop thing}
- On the page, every pod has the new key, and payments still fail. Find out why.
`);
