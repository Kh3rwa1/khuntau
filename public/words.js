// Words: the second half of the translator. The story's translator (story.js `tr`, tables HI and SAT) knows every line
// the village speaks. The home screen, the boards, the friends' room, the results and the ring's own notices were written
// before there was a second language and set their English straight into the page. This module reads the page instead:
// every text node, placeholder and label that is still in English is looked up and replaced, the moment it is written
// (a MutationObserver runs before the next paint, so the English is never seen). It is fetched only when the language
// is not English, so an English player pays nothing.
//   Hindi for these lines is in HI below (written by Claude, unreviewed: design/santali-review.md lists them).
//   Santali comes from design/santali-strings.csv through the story's own table (tools/santali-import.mjs): the day a
//   speaker fills the sheet, every English line the game still shows is looked up there too, in every module.
// A line may hold numbers (# in the key, in order; {1} {2} in the answer when the order changes) and names ({a}, {b}).
// Players' own words are never touched: see KEEP.
const HI = {
  // home screen
  'Quick round': 'झटपट खेल', 'Friends': 'दोस्त', 'Animal': 'जानवर', 'Board': 'तालिका', 'Album': 'एल्बम', 'Village talk': 'गाँव की बातें', "Friends' room": 'दोस्तों का कमरा', 'Clothes and hair': 'कपड़े और बाल', 'Play with friends': 'दोस्तों के साथ खेलो', 'Close': 'बंद करो',
  'Level #': 'लेवल #', 'Level # · ': 'लेवल # · ', 'Play today to start a streak': 'आज खेलो, सिलसिला शुरू करो', 'Day # streak': 'लगातार # दिन', 'play to keep it': 'इसे बचाने के लिए खेलो',
  'In the ring:': 'खूँटे पर:', 'Change': 'बदलो', "Today's board": 'आज की तालिका', 'See board': 'तालिका देखो', 'Play for your village': 'अपने गाँव के लिए खेलो', 'Choose': 'चुनो',
  'Get a reminder every evening': 'हर शाम याद दिलाओ', 'Turn on': 'चालू करो', 'Keep my progress': 'मेरा खेल बचाकर रखो', 'Credits': 'आभार', 'Wardrobe': 'पहनावा', 'Village Cup': 'गाँव कप',
  'You are offline. Solo play works; the board and friends need internet.': 'इंटरनेट नहीं है। अकेले खेल सकते हो; तालिका और दोस्तों के लिए इंटरनेट चाहिए।',
  'Playing now': 'अभी खेल रहे हैं', 'Create a room': 'कमरा बनाओ', 'Join room': 'कमरे में जाओ', 'Privacy policy': 'निजता नीति', 'Your name': 'तुम्हारा नाम', 'Room code': 'कमरे का कोड',
  'Made by Dulor (Tumdah). Music: Dulor (Tumdah), all rights reserved. Bull, cow & movements: Quaternius (CC0). People: MakeHuman (CC0). Tree bark and leaves: Poly Haven, ambientCG (CC0). Sound effects via Openverse: Freesound, CC0; bull bellow by confusion_music (CC BY 4.0). three.js (MIT). Fonts: SIL Open Font License.':
    'बनाया: Dulor (Tumdah)। संगीत: Dulor (Tumdah), सर्वाधिकार सुरक्षित। बैल, गाय और चाल: Quaternius (CC0)। लोग: MakeHuman (CC0)। आवाज़ें Openverse से: Freesound, CC0; बैल की हुंकार confusion_music (CC BY 4.0)। three.js (MIT)। फ़ॉन्ट: SIL Open Font License।',
  'Best #': 'सबसे अच्छा #', 'Brown bull': 'भूरा बैल', 'White bull': 'सफ़ेद बैल', 'Black bull': 'काला बैल', 'Red cow': 'लाल गाय', 'White cow': 'सफ़ेद गाय',
  'Steady': 'शांत', 'Quick': 'फुर्तीला', 'Heavy': 'भारी', 'Sly': 'चालाक', 'Restless': 'बेचैन',
  'Steady: the one you know': 'शांत: जिसे तुम जानते हो', 'Quick: short warning, fast charge, but he tires': 'फुर्तीला: कम चेतावनी, तेज़ हमला, पर थक जाता है', 'Heavy: a long warning, then he comes hard and is up again fast': 'भारी: देर तक चेतावनी, फिर ज़ोर का हमला और जल्दी फिर खड़ा',
  'Sly: she fakes from the very first charge': 'चालाक: पहले ही हमले से झाँसा देती है', 'Restless: she gives you no rest between charges': 'बेचैन: हमलों के बीच साँस नहीं लेने देती', 'Could not load that animal': 'वह जानवर खुल नहीं पाया',
  // ranks, levels, shirts, missions
  'Calf': 'बछड़ा', 'Herder': 'चरवाहा', 'Drum Beater': 'नगाड़ा बजाने वाला', 'Hide Waver': 'खाल लहराने वाला', 'Bull Teaser': 'बैल छेड़ने वाला', 'Bull Tamer': 'बैल साधने वाला', 'Ring Master': 'खूँटे का उस्ताद', 'Khuntau Hero': 'खुंटाउ का वीर', 'Village Pride': 'गाँव की शान', 'Sohrai Legend': 'सोहराय का महारथी',
  'Paste white': 'चावल-लेप सफ़ेद', 'Saffron': 'केसरिया', 'Sal green': 'साल हरा', 'Red ochre': 'गेरू लाल', 'Indigo': 'नीला', 'Festival gold': 'पर्व का सुनहरा',
  '{a} unlocks at level #': '{a} लेवल # पर खुलेगा', '{a}: unlocks at level #': '{a}: लेवल # पर खुलेगा', 'New shirt: {a}': 'नई कमीज़: {a}', 'Level #: {a}': 'लेवल #: {a}', 'Level #! {a}': 'लेवल #! {a}',
  'Snatch # pithas': '# पीठा झपटो', 'Dodge # charges': '# हमलों से बचो', 'Play # runs': '# दौर खेलो', 'Score # in one run': 'एक दौर में # अंक लाओ', 'Reach a ×# combo': '×# लगातार तक पहुँचो', 'Drink a handi': 'एक हँड़िया पियो', 'Drink # handi': '# हँड़िया पियो', 'Play a round with friends': 'दोस्तों के साथ एक दौर खेलो',
  'Mission done: {a}': 'काम पूरा: {a}', 'All # missions: +# bonus': 'तीनों काम पूरे: +{2} इनाम',
  // the board and the villages
  "Today's top": 'आज के अव्वल', 'Today': 'आज', 'All time': 'अब तक', 'Villages': 'गाँव', 'Your village': 'तुम्हारा गाँव', 'Close': 'बंद करो', 'Loading…': 'खुल रहा है…', 'Loading villages…': 'गाँव खुल रहे हैं…',
  'Your best score each day counts for your village. A village scores with its 10 best players, and shows on the board once 3 people play for it.': 'हर दिन का तुम्हारा सबसे अच्छा स्कोर तुम्हारे गाँव के लिए गिना जाता है। गाँव का स्कोर उसके 10 सबसे अच्छे खिलाड़ियों से बनता है, और 3 लोग खेलें तब गाँव तालिका में दिखता है।',
  'Play for this village': 'इस गाँव के लिए खेलो', 'Not now': 'अभी नहीं', 'Your district': 'तुम्हारा ज़िला', 'Village name': 'गाँव का नाम', 'Other district': 'कोई और ज़िला', 'Choose your district first.': 'पहले अपना ज़िला चुनो।', 'Type your village name.': 'अपने गाँव का नाम लिखो।',
  'Use letters only for the village name.': 'गाँव के नाम में सिर्फ़ अक्षर लिखो।', 'Too many changes. Try again in a minute.': 'बहुत बार बदला। एक मिनट बाद फिर कोशिश करो।', 'Saving…': 'बच रहा है…', 'Could not load. Try again.': 'खुल नहीं पाया। फिर कोशिश करो।',
  'You play for {a}!': 'तुम {a} के लिए खेलते हो!', 'From tomorrow you play for {a}': 'कल से तुम {a} के लिए खेलोगे', 'Playing for {a}': '{a} के लिए खेल रहे हो', '{a} is ## today': 'आज {a} नंबर # पर है', '# to pass {a}': '{a} से आगे जाने को # और', '{a}: # of # players needed today': '{a}: आज {2} में से {1} खिलाड़ी',
  '{a}: # of # players today': '{a}: आज {2} में से {1} खिलाड़ी', '# kept the festival today': 'आज # ने पर्व मनाया', 'This week: {a} leads with #': 'इस हफ़्ते: {a} # से आगे है', 'No village has # players yet today. Bring yours!': 'आज अभी किसी गाँव में # खिलाड़ी नहीं। अपने गाँव को लाओ!',
  '# village today': 'आज # गाँव', '# villages today': 'आज # गाँव', '# best players count': '# सबसे अच्छे खिलाड़ी गिने जाते हैं', '# player today': 'आज # खिलाड़ी', '# players today': 'आज # खिलाड़ी', 'resets at midnight': 'आधी रात को नई शुरुआत',
  'Nobody has scored today. Be first!': 'आज अभी किसी का स्कोर नहीं। पहले तुम बनो!', 'Best single runs ever': 'अब तक के सबसे अच्छे दौर', 'Could not load the board. Check your connection.': 'तालिका खुल नहीं पाई। अपना इंटरनेट देखो।',
  'You are ## of # today': 'आज # में तुम नंबर {1} पर हो', '# behind {a}': '{a} से # पीछे', 'defend it!': 'इसे बचाओ!', '{a} leads today with #': 'आज {a} # से आगे है', '## today of #. The ring is yours!': 'आज # में नंबर {1}। खूँटा तुम्हारा है!', '## today of #': 'आज {2} में नंबर {1}', '# more to pass {a}': '{a} से आगे जाने को # और',
  'Saved. You are ## today': 'बच गया। आज तुम नंबर # पर हो', 'Saved. Your next run goes on the board': 'बच गया। तुम्हारा अगला दौर तालिका में जाएगा', 'pass {a}': '{a} से आगे',
  // keep my progress, reminders
  'Your code': 'तुम्हारा कोड', 'Write it down. It brings back your level, your days and your shirts on a new phone, or if this browser is cleared.': 'इसे लिख लो। नए फ़ोन पर, या ब्राउज़र साफ़ हो जाए तो, यही तुम्हारा लेवल, खेले हुए दिन और कमीज़ें वापस लाता है।', 'Restore': 'वापस लाओ', 'CODE': 'कोड',
  'Could not get a code. Try again later.': 'कोड नहीं मिल पाया। बाद में फिर कोशिश करो।', 'No connection. The code comes when you are online.': 'इंटरनेट नहीं है। इंटरनेट आने पर कोड मिलेगा।', 'No connection. Try again when you are online.': 'इंटरनेट नहीं है। इंटरनेट आने पर फिर कोशिश करो।',
  'The code has # letters and numbers.': 'कोड में # अक्षर और अंक होते हैं।', "That is this phone's own code.": 'यह तो इसी फ़ोन का कोड है।', 'No progress found for that code.': 'इस कोड से कोई खेल नहीं मिला।', 'Could not restore. Try again.': 'वापस नहीं ला पाए। फिर कोशिश करो।', 'Could not restore. Check your connection.': 'वापस नहीं ला पाए। अपना इंटरनेट देखो।',
  'Too many requests from your network right now. Try again in a minute.': 'तुम्हारे नेटवर्क से अभी बहुत लोग पूछ रहे हैं। एक मिनट बाद फिर कोशिश करो।', 'Could not turn on reminders on this browser': 'इस ब्राउज़र में याद दिलाना चालू नहीं हो पाया', 'Reminders stay off': 'याद दिलाना बंद रहेगा',
  'Done. One reminder each evening, only if you have not played': 'हो गया। हर शाम एक बार याद दिलाएँगे, जब तुमने खेला न हो', 'Remind me every evening': 'मुझे हर शाम याद दिलाओ', 'Play for your village: choose it': 'अपने गाँव के लिए खेलो: गाँव चुनो', 'Save': 'बचाओ',
  // friends: rooms, lobby, voice
  'Invite on WhatsApp': 'WhatsApp पर बुलाओ', 'Copy link': 'लिंक कॉपी करो', 'Link copied': 'लिंक कॉपी हो गया', 'Turn on voice chat': 'आवाज़ से बात चालू करो', 'Join requests: on': 'आने की माँग: चालू', 'Start round': 'दौर शुरू करो', 'Start round (solo)': 'दौर शुरू करो (अकेले)', 'Start round · # players': 'दौर शुरू करो · # खिलाड़ी',
  'Walk in the village together': 'साथ में गाँव घूमो', 'Waiting for the host to start the round…': 'कमरे का मालिक दौर शुरू करे, इसका इंतज़ार…', 'Waiting for the host to start': 'कमरे का मालिक शुरू करे, इसका इंतज़ार', 'Waiting for host…': 'मालिक का इंतज़ार…', 'Leave room': 'कमरा छोड़ो', 'Accept': 'आने दो', 'No': 'नहीं', 'Back to lobby': 'कमरे में वापस', 'Back in the lobby': 'कमरे में वापस',
  'Shown on home screens: on': 'सबको दिखे: चालू', 'Shown on home screens: off': 'सबको दिखे: बंद', 'Share the code. Start when everyone is in.': 'कोड भेजो। सब आ जाएँ तब शुरू करो।', "{a}'s room": '{a} का कमरा', '# of # players': '{2} में से {1} खिलाड़ी', 'round on, you join the next one': 'दौर चल रहा है, तुम अगले में आओगे', 'waiting to start': 'शुरू होने का इंतज़ार',
  'Ask to join': 'आने को पूछो', 'Asking… cancel': 'पूछ रहे हैं… रद्द करो', '{a} wants to join': '{a} आना चाहता है', '{a} did not answer': '{a} ने जवाब नहीं दिया', '{a} let you in!': '{a} ने आने दिया!', '{a} said not now': '{a} ने कहा अभी नहीं', 'That room is full (# players).': 'वह कमरा भरा है (# खिलाड़ी)।', 'That room is full now': 'वह कमरा अब भर गया',
  'That room is gone': 'वह कमरा अब नहीं है', 'That room is not taking requests': 'वह कमरा माँग नहीं ले रहा', 'Too many people are asking. Try again': 'बहुत लोग पूछ रहे हैं। फिर कोशिश करो', 'Type your name, then tap Ask to join again.': 'अपना नाम लिखो, फिर दोबारा "आने को पूछो" दबाओ।', 'Room codes have # letters or numbers.': 'कमरे के कोड में # अक्षर या अंक होते हैं।',
  'Connecting…': 'जुड़ रहा है…', 'Connection lost': 'संपर्क टूट गया', 'Reconnecting…': 'फिर जुड़ रहा है…', 'Reconnected. You will be back in next round.': 'फिर जुड़ गए। अगले दौर में तुम वापस होगे।', 'Could not join': 'जुड़ नहीं पाए', 'Could not reach the room. Check your internet and try again.': 'कमरे तक नहीं पहुँच पाए। इंटरनेट देखो और फिर कोशिश करो।',
  'A round is in progress. You will join the next one.': 'एक दौर चल रहा है। तुम अगले में आओगे।', 'The round is finishing. The next one starts from here.': 'दौर ख़त्म हो रहा है। अगला यहीं से शुरू होगा।', 'Round on!': 'दौर शुरू!', 'Round over': 'दौर ख़त्म', 'You won the round!': 'यह दौर तुमने जीता!', '{a} won the round': 'यह दौर {a} ने जीता',
  'You win!': 'तुम जीते!', '{a} wins!': '{a} जीता!', 'Time is up': 'समय पूरा', 'The bull got everyone': 'बैल ने सबको पकड़ लिया', 'You are out. Watch, or go back to the lobby.': 'तुम बाहर हो। देखो, या कमरे में वापस जाओ।', '{a} got horned!': '{a} को सींग लगा!', '{a} is out!': '{a} बाहर!', '{a} got it!': '{a} ने झपट लिया!', '{a} drank the handi!': '{a} ने हँड़िया पी!',
  'Wave the HIDE to pull the bull onto you, so a friend can grab. Or grab first!': 'खाल लहराकर बैल को अपनी ओर खींचो, ताकि दोस्त झपट सके। या पहले ख़ुद झपटो!', 'Q waves the hide and pulls the bull onto you. Team up, or race for the pitha!': 'Q से खाल लहराओ और बैल को अपनी ओर खींचो। मिलकर खेलो, या पीठा के लिए होड़ करो!',
  'Mic muted · tap to unmute': 'माइक बंद · चालू करने को दबाओ', 'Voice on · tap to mute': 'आवाज़ चालू · बंद करने को दबाओ', 'Microphone blocked. Allow it in browser settings.': 'माइक रुका हुआ है। ब्राउज़र की सेटिंग में इजाज़त दो।', 'Voice is on. Waiting for a friend to turn theirs on.': 'आवाज़ चालू है। दोस्त अपनी चालू करे, इसका इंतज़ार।',
  'Voice on. Music and crowd noise are off so you can hear each other.': 'आवाज़ चालू। संगीत और भीड़ का शोर बंद है, ताकि एक-दूसरे को सुन सको।', 'Voice connected: {a}': 'आवाज़ जुड़ी: {a}', 'Voice lost: {a}. Reconnecting…': 'आवाज़ टूटी: {a}। फिर जुड़ रही है…', 'Voice with {a} is blocked by the network': '{a} के साथ आवाज़ नेटवर्क ने रोक दी',
  'Come play Sohrai with me! Snatch the pitha before the bull gets you.': 'मेरे साथ सोहराय खेलो! बैल पकड़े उससे पहले पीठा झपटो।', 'Copied. Paste it with the game link.': 'कॉपी हो गया। खेल के लिंक के साथ चिपकाओ।', 'Score card saved. Attach it to your WhatsApp message.': 'स्कोर कार्ड बच गया। अपने WhatsApp संदेश के साथ लगाओ।',
  'Someone': 'कोई', 'Player': 'खिलाड़ी', 'Your friend': 'तुम्हारा दोस्त', 'Both hop on a ride': 'दोस्त भी सवारी करे', 'Online rounds keep going while this menu is open.': 'यह मेन्यू खुला हो तब भी ऑनलाइन दौर चलता रहता है।',
  // Village Cup (the words on the pitch itself are drawn, not written: they stay as they are)
  'Football': 'फ़ुटबॉल', 'Bicycle race': 'साइकिल दौड़', 'Motorcycle race': 'मोटरसाइकिल दौड़', 'Play all three events': 'तीनों खेल खेलो', 'Back': 'वापस', 'Exit': 'बाहर', 'Next': 'आगे', 'Help': 'मदद', 'Boost': 'ज़ोर', 'Shoot': 'मारो', 'Fire': 'मारो', 'Score': 'स्कोर', 'Title': 'ख़िताब', 'Winner': 'विजेता', 'Draw': 'बराबर',
  'Practise against Biru or host a cup from a friends room.': 'बिरू के साथ अभ्यास करो, या दोस्तों के कमरे से कप कराओ।', 'Start an event for everyone in the lobby.': 'कमरे में सबके लिए एक खेल शुरू करो।', 'Football · # points for a win, # for a draw': 'फ़ुटबॉल · जीत के # अंक, बराबरी का #', 'Highest total wins the cup': 'सबसे ज़्यादा अंक वाला कप जीतता है',
  'Racing · # / # / # for the top three': 'दौड़ · पहले तीन को # / # / #', 'SOLO': 'अकेले', 'FRIENDS ROOM': 'दोस्तों का कमरा', 'Cup standings': 'कप की तालिका', 'End for all': 'सबके लिए ख़त्म करो', 'Returning to the lobby shortly': 'थोड़ी देर में कमरे में वापसी', 'Finished ##': 'पूरा किया, नंबर #',
  'Orange': 'नारंगी', 'Teal': 'हरा-नीला', 'Orange # – # Teal': 'नारंगी # – # हरा-नीला', 'Two laps': 'दो चक्कर', 'Attack ↑': 'हमला ↑', 'Attack ↓': 'हमला ↓', 'Drag to move. Hold shoot near the ball.': 'खींचकर चलो। गेंद के पास "मारो" दबाए रखो।', '← Inner': '← अंदर', 'Outer → Follow gold strips. Boost #%': 'बाहर → सुनहरी पट्टियों पर चलो। ज़ोर #%', 'Orange # – # Teal': 'नारंगी # – # हरा-नीला',
  '← Lane →': '← लेन →', '↓ Brake': '↓ ब्रेक', 'Gold strips': 'सुनहरी पट्टियाँ', 'Boost #%': 'ज़ोर #%',
  'Lap #/#': 'चक्कर #/#', '#s': '# सेकंड', '#/# · Football': '#/# · फ़ुटबॉल', '#/# · Bicycle race': '#/# · साइकिल दौड़', '#/# · Motorcycle race': '#/# · मोटरसाइकिल दौड़', 'GOAL!': 'गोल!', 'Watching': 'देख रहे हो',
  // results and the ring's own notices
  '{a} scored #. Beat it!': '{a} का स्कोर #। इससे आगे जाओ!', 'You beat {a}!': 'तुमने {a} को हरा दिया!', 'You beat them!': 'तुमने उन्हें हरा दिया!', 'You beat your friend!': 'तुमने अपने दोस्त को हरा दिया!', 'You passed {a}!': 'तुम {a} से आगे निकल गए!', 'Golden pitha! +#': 'सुनहरा पीठा! +#',
  'Play again': 'फिर खेलो', 'Share score': 'स्कोर भेजो', 'Menu': 'मेन्यू', 'points': 'अंक', 'time': 'समय', 'pass': 'आगे', 'best': 'सबसे अच्छा', 'Exit full screen': 'पूरी स्क्रीन से बाहर', 'Mute sound': 'आवाज़ बंद', 'Unmute sound': 'आवाज़ चालू', 'Mute microphone': 'माइक बंद', 'Unmute microphone': 'माइक चालू',
  'Could not load. Refresh to retry': 'खुल नहीं पाया। पेज दोबारा खोलो', 'Can you beat me?': 'क्या तुम मुझसे आगे जा सकते हो?',
};
// Places where players' own words stand (names, messages, a village's name): never looked up, whatever they spell.
const KEEP = '#boardList li > span:nth-child(2), #plist .pn, #resultList .rn, .nametag, #talk .tk-msg, #talk .tk-who, #talkBubble, #talkToast, #vilDist, #vilList, input, textarea, [data-own]';
const key = s => s.replace(/\d+/g, '#');
const PAT = Object.keys(HI).filter(k => k.includes('{')).map(k => [new RegExp('^' + k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{(\w)\}/g, '(?<$1>.+?)').replace(/#/g, '\\d+') + '$'), k]);

export function initWords({ tr, lang }) {
  const done = new WeakMap(); let on = false, obs = null;
  // one line: the story's table first (Hindi or Santali), then this module's Hindi
  const raw = k => { const l = lang(); if (l === 'en') return null; if (l === 'hi' && HI[k] != null) return HI[k]; const v = tr(k); return v !== k && v != null ? v : null; };
  const fill = (v, nums, names) => { let i = 0; v = v.replace(/\{(\d)\}/g, (_, n) => nums[n - 1] ?? ''); v = v.replace(/#/g, () => nums[i++] ?? ''); return names ? v.replace(/\{([a-z])\}/g, (_, n) => names[n] ?? '') : v; };
  function one(s) { s = s.replace(/\s+/g, ' '); let v = raw(s); if (v != null) return v; // the Village Cup pads its score line with double spaces
    const nums = s.match(/\d+/g) || [], k = key(s); if (nums.length && (v = raw(k)) != null) return fill(v, nums);
    if (/[a-z]/.test(s)) for (const [re, pk] of PAT) { const m = re.exec(s); if (!m) continue; v = raw(pk); if (v == null) continue; let rest = s; for (const n in m.groups) rest = rest.replace(m.groups[n], ''); // numbers outside the names, in order
      return fill(v, rest.match(/\d+/g) || [], Object.fromEntries(Object.entries(m.groups).map(([n, x]) => [n, one(x) ?? x]))); }
    return null; }
  function say(s) { if (s == null || lang() === 'en') return s; const t = String(s).trim(); if (!t || !/[A-Za-z]/.test(t)) return s;
    let v = one(t);
    for (const sep of [' · ', ': ']) if (v == null && t.includes(sep)) { let hit = false; const parts = t.split(sep).map(p => { const x = one(p.trim()); if (x != null) hit = true; return x ?? p; }); if (hit) v = parts.join(sep); } // 'Day 1: Um Hilok' (album) too
    if (v == null) { const m = /^(.*?[.!?।]) (\S.*)$/.exec(t); if (m) { const a = one(m[1]), b = say(m[2]); if (a != null || b !== m[2]) v = (a ?? m[1]) + ' ' + b; } } // two sentences set as one line
    return v == null ? s : String(s).replace(t, () => v); }
  const kept = e => !e || /^(SCRIPT|STYLE)$/.test(e.tagName) || !!e.closest(KEEP);
  function text(n) { const p = n.parentElement; if (kept(p)) return; const s = n.nodeValue; if (!/[A-Za-z]{2}/.test(s)) return; const d = done.get(n); if (d && d.out === s) return;
    const v = say(s); if (v !== s) { done.set(n, { en: s, out: v }); n.nodeValue = v; } }
  const ATTR = ['placeholder', 'aria-label', 'title'];
  function attrs(e) { for (const a of ATTR) { const s = e.getAttribute && e.getAttribute(a); if (!s || !/[A-Za-z]{2}/.test(s)) continue; if (a !== 'placeholder' && kept(e)) continue; const v = say(s); if (v !== s) { (e.__en ||= {})[a] = s; e.setAttribute(a, v); } } }
  function sweep(root) { if (!root) return; if (root.nodeType === 3) return text(root); if (root.nodeType !== 1) return; attrs(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT); for (let n; (n = w.nextNode());) n.nodeType === 3 ? text(n) : attrs(n); }
  function undo() { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let n; (n = w.nextNode());) { if (n.nodeType === 3) { const d = done.get(n); if (d && d.out === n.nodeValue) n.nodeValue = d.en; done.delete(n); } else if (n.__en) { for (const a in n.__en) n.setAttribute(a, n.__en[a]); n.__en = null; } } }
  function watch() { if (obs) return; obs = new MutationObserver(list => { if (lang() === 'en') return;
      for (const m of list) { if (m.type === 'characterData') text(m.target); else if (m.type === 'attributes') attrs(m.target); else for (const n of m.addedNodes) sweep(n); } });
    obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTR }); }
  // called at the start and whenever the language changes: back to the English that was written, then into the new language
  function refresh() { undo(); on = lang() !== 'en'; document.documentElement.dataset.words = lang(); if (on) { watch(); sweep(document.body); } }
  refresh();
  return { refresh, say, debug: { HI, PAT, KEEP } };
}
