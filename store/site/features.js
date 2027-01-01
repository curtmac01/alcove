const $=s=>document.querySelector(s)
const notes=[
['Today','A page for today.','Open Alcove to a fresh page. Write a few lines over coffee or make a list for the day ahead.','daily'],
['Calendar','Find it by date.','Tap a date to revisit a memory or plan ahead. Flashback brings back notes from this day in years past.','calendar'],
['Weekly','A week in focus.','Pick three goals on Monday. Check them off as you go, then look back on Friday and decide what to carry forward.','weekly']]

function showFeature(index) {
  const [,title,description,screen] = notes[index]
  document.querySelectorAll('.tabs button').forEach((button,i) => {
    button.setAttribute('aria-pressed',i===index)
  })
  $('.feature h2').textContent = title
  $('.feature p').textContent = description
  $('.demo .phone').className = 'phone '+screen
  const image = $('.demo img')
  image.alt = 'Alcove on iPhone, '+screen
  image.src = 'img/'+screen+'.png'
}
document.querySelectorAll('[data-n]').forEach(button => {
  button.addEventListener('click',()=>showFeature(Number(button.dataset.n)))
})
