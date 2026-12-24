LabFilm.kit("fin-security-master", `
# fin-security-master | 👶 | They still call him Baby. / He has a beard
@title 👶 🧔
- Two pictures, one man. His neighbours know that. Does a computer know it too? {hop 2}
@scene home | Radha, customer
- Friday evening. Radha only wants a quick look at her shares. {table 📱🍎}
Radha: I sold them? When? {sign 📱 You sold VINDLG}
Radha: And I bought others? I was asleep! {sign 📱 You bought VINDGL}
- And her chart starts today. The past is gone. {look radha}
@scene office | Anita, asset management ; Pankaj, operations
Pankaj: 3,100 customers. They all sold, and they all bought. {num 3100 | customers who did nothing}
Anita: But nobody pressed a button!
Pankaj: The company has a new name. So two letters changed in its short code. {sign 🏷️ VINDLG, now VINDGL}
- Two letters. But that code was our key, so the system saw a stranger. {look anita}
@stall
p: My neighbour is called Baby. He has a beard, and three children! {table 👶🧔}
j: So a name isn't enough. We need something that never changes!
@map a 🏷️ Old code > c 🔑 Own number ; b 🏷️ New code > c ; c > d 📚 History
- Right. Each share gets a number of our own. It stays for ever. {hot c}
- The codes are only names, and each name has a date. {a>c until Friday} {b>c from Friday}
- And the past? Still there. {c>d all here} {ok d}
@decide Tomorrow, a company gets a new name | 🏷️
- Now you. What do you write in the list?
A Write over the old name = Then last year's papers make no sense. C is better: add the new name, with a date.
B Make a new share = Then the past is gone again. C is better: add the new name, with a date.
C* Add the new name, with a date = Good choice! Both names lead to the same share.
@scene home | Radha, customer
- The same Friday, with the new list. {table 📱🍎}
Radha: Oh. My company has a new name. {sign 📱 New name, same share}
Radha: And that's all? {look radha}
- That's all. {rule The number stays. | The name has a date.}
@lesson 👶 | Give it your own number. | A name is a note with a date. | Baby stays Baby
r: The price? Somebody has to look after that list.
p: And Baby stays Baby. Even when he's a grandfather! {hop thing}
- Later, a new company takes the old code. On the page, you see who gets the history.
`);
