LabFilm.kit("og-production", `
# og-production | 👋 | Uncle's last goodbye, / for the third time
@title 👋 🚗
- Uncle says his last goodbye, and sits down again. Outside, the driver has already started the car! {hop 1}
@stall
p: I tell a guest: I close at eight. Then I stay until nine. Who tells the guest? {table 🕗🕘}
j: Just write a new sign!
r: He has already read the old one. An oil company had the same problem.
@scene office | Mary, production manager ; Sarah, oil accountant ; Rohan, junior developer
- Two partners have written. Same oil field, same month. {table ✉️✉️}
Mary: One letter says 1,800,000 barrels. The other one says 18,000 less. {sign 18,000 barrels apart}
Sarah: The second one is right. I corrected it.
Rohan: And does the first partner know? {look rohan}
- Sarah opens the two files. {sign 📄📄 FINAL, and FINAL}
Mary: They had lunch together yesterday. {look mary}
@map a 🌡️ Sensor > b ⚖️ Meter > c 🖥️ Software > d 📄 Report
- Warm oil takes more space. So the meter needs the temperature. But the sensor broke. {no a}
- The meter used a fixed value, and raised a flag: not measured! {hot b} {b>c flag}
- Our software didn't copy the flag. So for 12 days, we counted too much. {no c} {c>d too much}
@time 4 Dec 📄 FINAL | +9 Dec ✏️ Corrected | +10 Dec 📄 FINAL
- On the fourth, the first partner gets the wrong number. {hot 1}
- On the ninth, Sarah corrects it. Only the second partner gets the new one. {show 2 3} {ok 3} {no 1}
@decide One partner has the old number | 📄
- Now you. The old report is already in the partner's office. What do you do?
A* Tell both: version 2, and why = Good choice! And keep version 1, so everybody can compare.
B Replace the file quietly = Then nobody can explain the two numbers. A is better: tell both.
C Wait until somebody asks = Until then, they plan with the old number. A is better: tell both.
@scene office | Mary, production manager ; Sarah, oil accountant
- Mary calls both. Then auditors come, and check ten old days. {sign 🔎 10 days to check}
Sarah: For nine days, we showed every step.
Mary: And the tenth?
Sarah: Somebody had typed over the old value. {look sarah}
- That goes into their report. {rule Don't overwrite a closed number. | Send a new version, and say why.}
@lesson 👋 | Write a version, not FINAL. | Tell everyone who has the old one. | And who tells the driver?
r: Give every report a version and a reason.
j: And tell everybody who has the old one.
p: Uncle is at goodbye number three. Please, somebody tell the driver! {hop thing}
- On the page, you calculate how one broken sensor makes 18,000 barrels.
`);
