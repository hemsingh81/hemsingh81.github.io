LabFilm.kit("ds-interview-tier1", `
# ds-interview-tier1 | 🚿 | The answer / with no mistake in it
@title 🚿 ❓
- A pipe breaks on the third floor. The plumber repairs it in ten minutes. Perfect! {hop 1}
@stall
p: My brother lives below, on the second floor.
j: And? The pipe is dry again.
p: The pipe, yes. His bed isn't! {table 🚿🛏️}
@scene home | Lata, asks today ; Sonu, wants the job
- On Monday, Sonu has an interview. Today, Lata asks the questions. {table 👔📝}
Lata: Somebody sees the wrong page. What do you do? {sign Somebody sees the wrong page}
Sonu: Easy! Page off, find the mistake, test, page on. {hop sonu}
- Every word is right. {look sonu}
@time Evening 📱 Wrong page | +A minute 🔌 Page off | +An hour 🔧 Repaired
- It's evening, and somebody reads a letter that isn't hers. {hot 1}
- A minute later, the page is off. {show 2}
- After an hour, it's repaired, and it's tested, too. {show 3} {sign Who is missing here?}
@scene home | Sonu, wants the job ; Shyam, wrote the letter
- On the stairs stands Shyam. It was his letter. {look shyam}
Shyam: That's good. And when do I hear it? {dark}
Sonu: I forgot you. {dark off} {shake sonu}
@decide The page is off. What comes next? | 🔌
- Now you. The page is off. What comes next?
A Repair it quickly = Then he hears it from somebody else, or never. B is better.
B* Tell the person = Good choice! Today, and you do it yourself.
C Wait if he asks = He can't ask. He doesn't know it. B is better.
@map a 🔌 Page off > b 👤 The person ; b > +c 🔧 Repair
- First you stop it, so that nobody else can look. Then you tell the person it belongs to. {a>b today}
- And only then do you look for the reason. {show c} {b>c}
- {rule First the person, | then the pipe.}
@lesson 🚿 | A setting is wrong. | But it happens to somebody. | Who has to hear it?
r: After each technical answer, ask who's at the other end.
j: And your brother? Did the plumber go down to him?
p: No. My brother went up. With the bed! {hop thing}
- On the page, there are seventeen more questions, and a shirt in the machine.
`);
