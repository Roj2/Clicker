import { describe, expect, it } from 'vitest'
import { reflow } from './reflow'

const LONG_A = 'Permission is hereby granted, free of charge, to any person obtaining a copy'
const LONG_B = 'of this software and associated documentation files (the "Software"), to deal'

describe('reflow', () => {
  it('joins hard-wrapped lines into one paragraph', () => {
    expect(reflow(`${LONG_A}\n${LONG_B}`)).toBe(`${LONG_A} ${LONG_B}`)
  })

  it('keeps blank lines between paragraphs', () => {
    expect(reflow(`MIT License\n\nCopyright (c) Tailwind Labs, Inc.\n\n${LONG_A}\n${LONG_B}`))
      .toBe(`MIT License\n\nCopyright (c) Tailwind Labs, Inc.\n\n${LONG_A} ${LONG_B}`)
  })

  it('drops indentation, joining indented hard-wrapped lines too', () => {
    expect(reflow(`      ${LONG_A}\n      ${LONG_B}`)).toBe(`${LONG_A} ${LONG_B}`)
  })

  it('keeps short lines such as headings on their own line', () => {
    expect(reflow('Apache License\n                           Version 2.0, January 2004\n                        http://www.apache.org/licenses/'))
      .toBe('Apache License\nVersion 2.0, January 2004\nhttp://www.apache.org/licenses/')
  })

  it('starts each list item on a new line', () => {
    expect(reflow(`${LONG_A}\n- ${LONG_B}\n${LONG_A}\n(a) one\n1. two\n* three`))
      .toBe(`${LONG_A}\n- ${LONG_B} ${LONG_A}\n(a) one\n1. two\n* three`)
  })

  it('keeps each copyright notice on its own line', () => {
    expect(reflow('Copyright (c) 2017-2025 RustCrypto Developers\nCopyright (c) 2017 Artyom Pavlov\nCopyright © 2003-2009 Steven G. Kargl or\nCopyright 2019 Someone'))
      .toBe('Copyright (c) 2017-2025 RustCrypto Developers\nCopyright (c) 2017 Artyom Pavlov\nCopyright © 2003-2009 Steven G. Kargl or\nCopyright 2019 Someone')
  })

  it('still joins a sentence that wraps onto the word copyright', () => {
    expect(reflow(`${LONG_A}\ncopyright notice that is included in or attached to the work`))
      .toBe(`${LONG_A} copyright notice that is included in or attached to the work`)
  })

  it('handles Windows line endings and trailing spaces', () => {
    expect(reflow(`${LONG_A}  \r\n${LONG_B}\r\n\r\nend`)).toBe(`${LONG_A} ${LONG_B}\n\nend`)
  })
})
