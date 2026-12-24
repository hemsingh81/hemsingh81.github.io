LabFilm.kit("azs-compute", `
# azs-compute | 🏠 | A whole house / for one night
@title 🏠 🌙
- You need a bed for one night. So you buy a house? {hop 1}
@scene office | Vikram, CTO ; Ashok, FinOps analyst ; Nisha, data and AI lead
- Friday, 8:55. A bill hangs on the whiteboard, with a red circle. {sign 🔴 GPU???}
Vikram: 2,400 pounds for one machine. What does it do?
Ashok: Nothing. We needed it for one demo. {look ashok}
Vikram: And when does the demo end?
- Nisha slowly raises her hand. We never had a rule to switch it off. {hop nisha} {dark}
@bars The first full bill, in pounds | The whole bill = 6100 = 6,100 | +One machine = 2400 = 2,400
- 6,100 pounds, for everything the company runs. {hot 1}
- And this part is for a machine that sleeps. {show 2} {sign 😴 It does nothing}
@stall
j: Easy. We buy a cheaper machine!
p: For one night, I don't need a cheaper house. I need a room! {table 🏠🛏️}
@place 1 | 🏠 Own machine | +🏨 App Service | +🛎️ Container Apps | +🚕 Functions
- Your own machine is a house. You control all of it, and you repair the roof. {hot 1}
- App Service is a hotel. Container Apps is a flat with service. {cool 1} {show 2 3}
- Functions is a taxi. You pay for the ride. {show 4}
- Each step takes work off your hands, and some control. {rule Go as far as you can, | and name what stops you.}
@decide The assistant works from 8 to 7 | 🤖
- Now you. People ask the assistant only in office hours. How should it run?
A One copy, day and night = Nobody waits, but it sleeps on your bill again. B is better: awake only when people work.
B* Awake by day, zero at night = Good choice! A timer starts one copy in the morning. At night, nothing runs.
C Switch it off by hand = It works, until somebody forgets. B is better: the timer never does.
@scene office | Nisha, data and AI lead ; Ashok, FinOps analyst
Nisha: At night, the first question waits a little. We can live with that. {sign 🌙 0 copies at night}
Ashok: Then I can finally clean this whiteboard. {hop ashok} {sign ✨ No red circle}
@lesson 🏠 | First ask what the work needs. | Then choose the home. | One night? Take a room!
r: First ask what the work really needs.
j: Then choose the home, and say why.
p: And for one night, take a room! {hop thing}
- Seven boxes stand on that whiteboard. On the page, you find a home for each.
`);
