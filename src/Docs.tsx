import { useEffect } from 'react'
import Markdown from 'markdown-to-jsx'
import { Link } from 'react-router-dom'
import readme from '../README.md?raw'
import './docs.css'

const revision = import.meta.env.VITE_REVISION
const source = revision
  ? readme.replace('**Final commit SHA:**', `**Final commit SHA:** [${revision}](https://github.com/NahidXpert/SafeLink/commit/${revision})`)
  : readme

export default function Docs() {
  useEffect(() => {
    const previousTitle = document.title
    document.title = 'SafeLink documentation'
    const section = document.getElementById(window.location.hash.slice(1))
    if (section) section.scrollIntoView()
    else window.scrollTo(0, 0)
    return () => { document.title = previousTitle }
  }, [])

  return (
    <main className="project-docs">
      <nav aria-label="Documentation">
        <Link to="/">SafeLink home</Link>
        <Link to="/login">View demo roles</Link>
      </nav>
      <Markdown options={{ disableParsingRawHTML: true, wrapper: 'article' }}>{source}</Markdown>
      <footer><Link to="/">Return to SafeLink</Link></footer>
    </main>
  )
}
