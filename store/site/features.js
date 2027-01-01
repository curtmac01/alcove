const $=s=>document.querySelector(s)
const notes=[
['Today','A page for today.','Open Alcove to a fresh page. Write a few lines over coffee or make a list for the day ahead.','daily'],
['Calendar','Find it by date.','Tap a date to revisit a memory or plan ahead. Flashback brings back notes from this day in years past.','calendar'],
['Planning','Week in focus.','Pick three goals on Monday. Check them off as you go, then look back on Friday and decide what to carry forward.','weekly'],
['Goals','Three wins a week.','Try checking off a goal. Finish all three for a little celebration.','goals'],
['Privacy','An extra lock for personal notes.','Keep a journal entry or a sensitive draft behind a separate vault password, even when Alcove is open.','vault'],
['Security','Private, even in the cloud.','Alcove encrypts every note on your device before it’s saved or synced. Without your key, the saved file reveals nothing you wrote.','security']]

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
  $('.goals').classList.toggle('complete',complete)
  if (!changed || !complete || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  for (let i=0;i<16;i++) {
    const spark = document.createElement('i')
    spark.className = 'spark'
    changed.parentElement.append(spark)
    const turn = 'rotate('+i*22.5+'deg) '
    spark.animate([
      {transform:turn+'translateY(-9px)',opacity:0},
      {opacity:1,offset:.2},
      {transform:turn+'translateY(-'+(i%2 ? 44 : 62)+'px) scale(.25)',opacity:0}
    ],{duration:680,easing:'ease-out'}).onfinish = () => spark.remove()
  }
}
goals.forEach(box => box.addEventListener('change',()=>updateGoals(box)))
updateGoals()

// Set to the versioned public URL after verifying the notarized release.
// Do not use releases/latest, which can still point to an older build.
const macDownload = 'https://github.com/curtmac01/alcove/releases/download/alcove-mac-build-16/Alcove.dmg'
if (macDownload) {
  const link = document.createElement('a')
  link.href = macDownload
  link.download = 'Alcove.dmg'
  link.innerHTML = '<svg aria-hidden="true"><use href="#mac"></use></svg>Download for Mac'
  document.querySelectorAll('.release .soon').forEach(message => {
    message.textContent = 'iPhone coming soon'
    message.before(link.cloneNode(true))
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
