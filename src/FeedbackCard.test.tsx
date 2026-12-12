import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FeedbackCard } from './FeedbackCard'

const feedback = vi.fn()
vi.mock('./analytics', () => ({ feedback: (...a: unknown[]) => feedback(...a) }))

describe('FeedbackCard', () => {
  beforeEach(() => feedback.mockClear())

  it('is collapsed until opened, then sends Sean Ellis + text and thanks', async () => {
    const user = userEvent.setup()
    render(<FeedbackCard />)

    // collapsed: one quiet line, no send button
    expect(screen.queryByRole('button', { name: 'Odeslat' })).toBeNull()

    await user.click(screen.getByRole('button', { name: /Napište nám/ }))
    expect(screen.getByRole('button', { name: 'Odeslat' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Hodně by mi chyběla' }))
    await user.type(screen.getByRole('textbox'), 'chybí Brno-venkov')
    await user.click(screen.getByRole('button', { name: 'Odeslat' }))

    expect(feedback).toHaveBeenCalledWith({
      sean_ellis: 'very',
      text: '[footer] chybí Brno-venkov',
    })
    expect(screen.getByText(/Díky/)).toBeVisible()
  })

  it('says what happens to a schedule correction: checked on the parish site, fixed in the app (feedback 11 Dec)', async () => {
    // it used to promise forwarding to the parish and the registry; nothing forwards anything
    const user = userEvent.setup()
    render(<FeedbackCard />)

    await user.click(screen.getByRole('button', { name: /Napište nám/ }))
    expect(screen.getByText(/ověříme na stránkách farnosti a zapracujeme do aplikace/)).toBeVisible()
    expect(screen.queryByText(/evidenci|předáme|předáváme/)).toBeNull()

    await user.type(screen.getByRole('textbox'), 'chybí Brno-venkov')
    await user.click(screen.getByRole('button', { name: 'Odeslat' }))
    expect(screen.getByText(/ověříme na stránkách farnosti a zapracujeme do aplikace/)).toBeVisible()
    expect(screen.queryByText(/evidenci|předáme|předáváme/)).toBeNull()
  })

  it('a burst of clicks sends once (sweep F5)', async () => {
    const user = userEvent.setup()
    render(<FeedbackCard />)
    await user.click(screen.getByRole('button', { name: /Napište nám/ }))
    await user.click(screen.getByRole('button', { name: 'Hodně by mi chyběla' }))
    const send = screen.getByRole('button', { name: 'Odeslat' })
    act(() => {
      for (let i = 0; i < 12; i++) send.click()
    })
    expect(feedback).toHaveBeenCalledTimes(1)
  })
})
