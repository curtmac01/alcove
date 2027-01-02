const $=s=>document.querySelector(s)
const notes=[
['Today','Start fresh each day.','Open Alcove to a fresh page. Write a few lines over coffee or make a list for the day ahead.','daily'],
['Calendar','Find it by date.','Tap a date to revisit a memory or plan ahead. Flashback brings back notes from this day in years past.','calendar'],
['Planning','Give your week direction.','Pick three goals on Monday. Check them off as you go, then look back on Friday and decide what to carry forward.','weekly'],
['Goals','Celebrate your wins.','Try checking off a goal. Finish all three for a little celebration.','goals'],
['Privacy','Keep personal notes private.','Keep a journal entry or a sensitive draft behind a separate vault password, even when Alcove is open.','vault'],
['Security','Protect every word.','Alcove encrypts every note on your device before it’s saved or synced. Without your key, the saved file reveals nothing you wrote.','security']]

function showFeature(index) {
  const [,title,description,screen] = notes[index]
  document.querySelectorAll('.tabs button').forEach((button,i) => {
    button.setAttribute('aria-pressed',i===index)
  })
  $('.feature h2').textContent = title
  $('.feature p').textContent = description
  const preview = ['goals','vault','security'].includes(screen)
  document.querySelectorAll('.sample').forEach(card => card.hidden = !card.classList.contains(screen))
  $('.demo .phone').hidden = preview
  if (preview) return
  $('.demo .phone').className = 'phone '+screen
  const image = $('.demo img')
  image.alt = 'Alcove on iPhone, '+screen
  image.src = 'img/'+screen+'.png'
}
document.querySelectorAll('[data-n]').forEach(button => {
  button.addEventListener('click',()=>showFeature(Number(button.dataset.n)))
})

const goals = [...document.querySelectorAll('.goals input')]
function updateGoals(changed) {
  const count = goals.filter(box => box.checked).length
  const complete = count === goals.length
  $('.progress').textContent = complete ? 'All three done!' : count+' of '+goals.length+' complete'
  if (changed) goalFeedback(changed.parentElement)
}
const goalEffects = new WeakMap();
function goalFeedback(li) {
  goalEffects.get(li)?.();
  const input = li.querySelector('input')
  if (!input.checked || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const box = input.getBoundingClientRect()
  const x = box.left + box.width/2, y = box.top + box.height/2
  const layer = document.createElement('div');
  layer.className = 'goalFX';
  layer.style.left = x+'px';
  layer.style.top = y+'px';
  document.body.append(layer);
  const sweep = li.animate({backgroundSize:['0% 100%','100% 100%']},{duration:520,easing:'ease-out'});
  const ring = document.createElement('span');
  layer.append(ring);
  ring.animate([{transform:'scale(.65)',opacity:1},{transform:'scale(2)',opacity:0}],{duration:480,fill:'forwards'});
  if (goals.every(box => box.checked)) {
    for (let i=0; i<12; i++) {
      const spark = document.createElement('i');
      layer.append(spark);
      const turn = 'rotate('+i*30+'deg) ';
      spark.animate([{transform:turn+'translateY(-7px)',opacity:0},{opacity:1,offset:.22},
        {transform:turn+'translateY(-'+(i%2?23:31)+'px) scale(.3)',opacity:0}],
        {duration:620,delay:70,fill:'both',easing:'ease-out'});
    }
  }
  const clear = () => {
    clearTimeout(timer);
    layer.remove();
    sweep.cancel();
    goalEffects.delete(li);
    document.removeEventListener('scroll',clear,true);
  };
  const timer = setTimeout(clear,720);
  document.addEventListener('scroll',clear,true);
  goalEffects.set(li,clear);
}
goals.forEach(box => box.addEventListener('change',()=>updateGoals(box)))
updateGoals()

// Set to the versioned public URL after verifying the notarized release.
// Do not use releases/latest, which can still point to an older build.
const macDownload = 'https://github.com/curtmac01/alcove/releases/download/alcove-mac-build-16/Alcove-Mac.dmg'
// Add the public listing URL when the iPhone app launches.
const appStoreURL = ''
if (macDownload) {
  const link = document.createElement('a')
  link.href = macDownload
  link.download = 'Alcove-Mac.dmg'
  link.innerHTML = '<svg aria-hidden="true"><use href="#mac"></use></svg>Download for Mac'
  document.querySelectorAll('.release .soon').forEach(message => {
    message.textContent = 'iPhone coming soon'
    message.before(link.cloneNode(true))
    if (appStoreURL) {
      const iphone = document.createElement('a')
      iphone.className = 'iphone'
      iphone.href = appStoreURL
      iphone.textContent = 'Get Alcove on the App Store'
      message.replaceWith(iphone)
    }
  })
  $('.get').textContent = 'Get Alcove ↓'
  $('.get').href = '#downloads'
}

const security = $('.security')
$('#showStored').addEventListener('click', event => {
  const stored = security.querySelector('.sealed').hidden
  security.querySelector('.sealed').hidden = !stored
  security.querySelector('.readable').hidden = stored
  event.currentTarget.textContent = stored ? 'Read the note' : 'See what gets saved'
})
