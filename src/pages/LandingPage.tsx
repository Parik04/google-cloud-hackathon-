import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ButtonLink } from '../components/Button'
import { HeroIllustration } from '../components/HeroIllustration'
import { PrivacyPanels } from '../components/PrivacyPanels'
import { ThemeToggle } from '../components/ThemeToggle'
import { Wordmark } from '../components/Wordmark'
import './LandingPage.css'

const navigation = ['Features', 'How it works', 'Privacy']

export function LandingPage() {
  return (
    <div className="landing">
      <header className="landing-header landing-container grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-4 sm:grid-cols-[1fr_auto_1fr]">
        <Wordmark className="landing-wordmark" />

        <nav
          aria-label="Primary"
          className="col-span-full row-start-2 justify-self-center sm:col-span-1 sm:col-start-2 sm:row-start-1"
        >
          <ul className="landing-nav flex flex-wrap justify-center gap-y-2 text-ink">
            {navigation.map((label) => (
              <li key={label}>
                {label === 'Privacy'
                  ? <a href="#privacy">{label}</a>
                  : <a role="link" aria-disabled="true">{label}</a>}
              </li>
            ))}
          </ul>
        </nav>

        <div className="col-start-2 row-start-1 justify-self-end sm:col-start-3">
          <ThemeToggle className="landing-theme-toggle" />
        </div>
      </header>

      <main className="landing-hero landing-container grid items-center md:grid-cols-2">
        <div>
          <h1 className="landing-heading font-semibold">
            Your money.
            <br />
            <span className="text-accent">Your privacy.</span>
          </h1>
          <p className="landing-description">
            Understand your spending without sharing your bank statement.
          </p>

          <div className="landing-actions flex flex-wrap items-center gap-y-3">
            <ButtonLink to="/import" className="landing-start">
              Get started <ArrowRight size={18} aria-hidden="true" />
            </ButtonLink>
            <Link to="/import?sample=1" className="landing-sample inline-flex min-h-11 items-center text-ink">
              Try with sample data
            </Link>
          </div>
        </div>

        <div className="landing-illustration">
          <HeroIllustration className="landing-illustration-artwork" />
        </div>
      </main>

      <section id="privacy" className="landing-privacy landing-container" aria-labelledby="landing-privacy-heading">
        <h2 id="landing-privacy-heading" className="landing-privacy__heading">Private by design.</h2>
        <p className="landing-privacy__intro">
          Gemini Nano reads your statement on this device. Only rounded totals are shared, and only when you approve them.
        </p>
        <PrivacyPanels />
      </section>
    </div>
  )
}
