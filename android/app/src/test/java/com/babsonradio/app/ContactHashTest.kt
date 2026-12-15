package com.babsonradio.app

import com.babsonradio.app.contacts.ContactHash
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ContactHashTest {
    @Test fun phoneVectors() {
        assertEquals("eefbb97695b88e7b302d33d538654e47451c864d98de1344fc5c2728a37504f0", ContactHash.phone("(781) 555-0123"))
        assertEquals("6bc0ebfd09cea14af324592144ade21b9c769910ed6d873227d0c21e0fc1c0a9", ContactHash.phone("1-617-555-0199"))
        assertEquals("43765f492845f334d9bc98fc57c0cf518115e84e4966cd49086cc530b2954e4e", ContactHash.phone("+1 508 555 0142"))
        assertNull(ContactHash.phone("0155550123"))
    }
    @Test fun emailVector() {
        assertEquals("2f34199a3ad5e8739a6df9d268d7fe301e56991a9699acd78481a700f493b445", ContactHash.email("  Jane.Doe@Babson.edu "))
    }
}
