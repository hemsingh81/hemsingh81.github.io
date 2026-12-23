LabFilm.kit("react-forms", `
# react-forms | 📝 | One mistake somewhere, / says the teacher
@title 📝 🤷
- You get your test back. On top it says: one mistake somewhere. Thank you, teacher! {hop 2}
@stall
r: We had a form with 40 fields. At the end it only said: not valid. {sign ❌ Not valid}
r: The browser had its rules, and the server had others. {sign 📏 Two sets of rules}
j: Then let's check only in the browser. That's quick!
p: So the pupil gives himself the marks? {table 📝🖍️}
@map a 🧑 User > b 🖥️ Browser > c 🗄️ Server
- The browser checks at once. That helps the user. {a>b text} {ok b}
- But anybody can go around the browser's check. {sign A check for help, not for safety}
- So the server checks again. It has the last word. {b>c form} {hot c}
@place 📏 One rule list | +🖥️ Browser | +🗄️ Server
- Write the rules once. That one list is called a schema. {hot 1}
- The browser reads it, and the server side reads it too. {show 2} {show 3}
- Some things only the server knows. Is this place still free? {bubble 3 Taken!}
@decide The server says: this time is taken | 📅
- Now you. The form comes back with a mistake. Where do you show it?
A* Right beside the field = Good choice! The user sees it, corrects it, and sends the form again.
B At the top: not valid = Then the user looks through all 40 fields. A is better: beside the field.
C Lock the send button = The user can't send, and doesn't know why. A is better: say it beside the field.
@compare 🙂 It helps | 🧾 It costs
- Mistakes are clear, also for people who listen to the page. {left Clear mistakes} {left Good for everyone}
- But the server's answer must name the field, and somebody must build that. {right Answers name the field} {right More to build}
- Remember this. {rule The browser helps, | the server decides.}
@lesson 📝 | Write the rules once. | Show the mistake beside the field. | Tell me where!
r: Write the rules once, and let the server decide.
j: And show each mistake right beside its field.
p: My wife says: you forgot something. For three days I've been searching! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
