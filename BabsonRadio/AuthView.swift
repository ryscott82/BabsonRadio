import SwiftUI

// MARK: - Auth Gate
// Shown when the user is not signed in. Wraps sign-in and create-account flows.

struct AuthView: View {
    @StateObject private var auth = AuthManager.shared
    @Environment(\.colorScheme) var scheme

    @State private var mode: Mode = .signIn
    @State private var email = ""   // just the part before the @
    @State private var domain = AuthManager.schoolDomains[0]   // default @babson.edu
    /// "name-olin" means name@olin.edu, "name-wellesley" means name@wellesley.edu, like the site's login.
    private var fullEmail: String {
        let t = email.replacingOccurrences(of: " ", with: "").lowercased()
        if t.contains("@") { return t }
        if t.hasSuffix("-olin") { return String(t.dropLast(5)) + "@olin.edu" }
        if t.hasSuffix("-wellesley") { return String(t.dropLast(10)) + "@wellesley.edu" }
        return t + domain
    }
    @State private var password = ""
    @State private var displayName = ""
    @State private var lastName = ""
    @State private var phoneNumber = ""
    @State private var gradYear = ""
    @State private var agreed = false
    @State private var showGuest = false
    @FocusState private var focusedField: Field?

    // Dev mode
    @State private var devTapCount = 0
    @State private var showDevEntry = false
    @State private var devPassword = ""
    @State private var devEmail = ""
    @FocusState private var devFieldFocused: Bool

    enum Mode { case signIn, createAccount }
    enum Field { case name, phone, email, password }

    var body: some View {
        ScrollView(showsIndicators: false) {
            VStack(spacing: 0) {

                // ── Logo block ─────────────────────────────────
                VStack(spacing: 4) {
                    Text("Babson")
                        .font(BRFont.display(16))
                        .foregroundColor(scheme == .dark ? .brAccent : .brGreen)
                        
                    Text("Radio")
                        .font(BRFont.display(52))
                        .foregroundColor(scheme == .dark ? .brDkText : .brLtText)
                        
                    Text("Student Radio — Babson College")
                        .font(BRFont.body(13, .regular))
                        .foregroundColor(scheme == .dark ? .brDkSub : .brLtSub)
                }
                .padding(.top, 72)
                .padding(.bottom, 52)

                // ── Mode toggle ────────────────────────────────
                HStack(spacing: 0) {
                    modeTab(title: "Sign In", active: mode == .signIn) {
                        withAnimation { mode = .signIn }
                    }
                    modeTab(title: "Create Account", active: mode == .createAccount) {
                        withAnimation { mode = .createAccount }
                    }
                }
                .background(HWFieldFill())
                .clipShape(RoundedRectangle(cornerRadius: 12))
                .overlay(
                    RoundedRectangle(cornerRadius: 12)
                        .stroke(scheme == .dark ? Color.brDkBorder : Color.brLtBorder, lineWidth: 1)
                )
                .padding(.horizontal, 24)
                .padding(.bottom, 28)

                // ── Fields ─────────────────────────────────────
                VStack(spacing: 14) {
                    if mode == .createAccount {
                        BRTextField(
                            placeholder: "First name",
                            text: $displayName,
                            icon: "person"
                        )
                        .focused($focusedField, equals: .name)
                        .transition(.move(edge: .top).combined(with: .opacity))

                        BRTextField(
                            placeholder: "Last name",
                            text: $lastName,
                            icon: "person"
                        )
                        .transition(.move(edge: .top).combined(with: .opacity))

                        PhoneField(phoneNumber: $phoneNumber)
                            .focused($focusedField, equals: .phone)
                            .transition(.move(edge: .top).combined(with: .opacity))

                        HStack(spacing: 10) {
                            Image(systemName: "graduationcap")
                                .font(.system(size: 14))
                                .foregroundColor(scheme == .dark ? .brDkSub : .brLtSub)
                                .frame(width: 20)
                            Picker("Graduation year", selection: $gradYear) {
                                Text("Graduation year").tag("")
                                ForEach(Terms.gradYearOptions(), id: \.value) { Text($0.label).tag($0.value) }
                            }
                            .pickerStyle(.menu)
                            .tint(scheme == .dark ? .brDkText : .brLtText)
                            Spacer()
                        }
                        .padding(.horizontal, 14).padding(.vertical, 8)
                        .background(HWFieldFill())
                        .clipShape(RoundedRectangle(cornerRadius: 12))
                        .transition(.move(edge: .top).combined(with: .opacity))
                    }

                    BRTextField(
                        placeholder: mode == .signIn ? "Email or Babson username" : "School username",
                        text: $email,
                        icon: "envelope",
                        keyboardType: .emailAddress,
                        textContentType: .username,
                        autocapitalization: .never,
                        suffix: domain,
                        domainChoice: $domain,
                        domainOptions: AuthManager.schoolDomains
                    )
                    .focused($focusedField, equals: .email)

                    BRTextField(
                        placeholder: "Password",
                        text: $password,
                        icon: "lock",
                        textContentType: mode == .signIn ? .password : .newPassword,
                        isSecure: true
                    )
                    .focused($focusedField, equals: .password)
                }
                .padding(.horizontal, 24)

                if mode == .createAccount {
                    AgreeToggle(agreed: $agreed)
                        .padding(.horizontal, 24)
                        .padding(.top, 14)
                }

                // ── Error message ──────────────────────────────
                if let err = auth.errorMessage {
                    HStack(spacing: 8) {
                        Image(systemName: "exclamationmark.circle")
                            .font(.system(size: 13))
                        Text(err)
                            .font(BRFont.body(13, .regular))
                    }
                    .foregroundColor(.brRed)
                    .padding(.horizontal, 24)
                    .padding(.top, 12)
                    .transition(.opacity)
                }

                // ── CTA button ─────────────────────────────────
                Button(action: submit) {
                    ZStack {
                        RoundedRectangle(cornerRadius: 12)
                            .fill(scheme == .dark ? Color.brAccent : Color.brGreen)
                            .frame(height: 52)

                        if auth.isLoading {
                            ProgressView()
                                .progressViewStyle(CircularProgressViewStyle(
                                    tint: scheme == .dark ? .brDkBg : .white
                                ))
                        } else {
                            Text(mode == .signIn ? "Sign in" : "Create account")
                                .font(BRFont.display(16))
                                
                                .foregroundColor(scheme == .dark ? Color.brDkBg : .white)
                        }
                    }
                }
                .buttonStyle(.plain)
                .padding(.horizontal, 24)
                .padding(.top, 24)
                .disabled(auth.isLoading)

                if mode == .signIn {
                    Button(auth.resetCooldown > 0
                           ? "Resend in \(auth.resetCooldown / 60):\(String(format: "%02d", auth.resetCooldown % 60))"
                           : "Forgot password?") { auth.sendPasswordReset(email: fullEmail) }
                        .disabled(auth.resetCooldown > 0)
                        .font(BRFont.body(13, .regular))
                        .foregroundColor(scheme == .dark ? .brDkSub : .brLtSub)
                        .padding(.top, 14)
                }
                if let info = auth.infoMessage {
                    Text(info)
                        .font(BRFont.body(12, .regular))
                        .foregroundColor(scheme == .dark ? .brDkSub : .brLtSub)
                        .padding(.horizontal, 24)
                        .padding(.top, 8)
                }

                // ── Guests ─────────────────────────────────────
                Button(action: { showGuest = true }) {
                    Text("No Babson email? Continue as a guest")
                        .font(BRFont.body(13, .medium))
                        .foregroundColor(scheme == .dark ? .brAccent : .brGreen)
                }
                .padding(.horizontal, 32)
                .padding(.top, 20)
                Text("Live radio is free. A student can unlock the rest.")
                    .font(BRFont.body(12, .regular))
                    .foregroundColor(scheme == .dark ? .brDkSub : .brLtSub)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 32)
                    .padding(.top, 6)
                    .padding(.bottom, 32)

                // ── Developer mode (hidden tap target) ─────────
                devModeSection
                    .padding(.bottom, 40)
            }
        }
        .hwSplash()
        .onTapGesture { focusedField = nil }
        .animation(.easeInOut(duration: 0.2), value: auth.errorMessage)
        .sheet(isPresented: $showGuest) { GuestAuthView() }
    }

    // MARK: - Actions

    private func submit() {
        focusedField = nil
        if mode == .signIn {
            auth.signIn(email: fullEmail, password: password)
        } else {
            auth.createAccount(
                email: fullEmail,
                password: password,
                displayName: displayName,
                lastName: lastName,
                phoneNumber: phoneNumber,
                gradYear: gradYear,
                agreed: agreed
            )
        }
    }

    // MARK: - Developer mode section

    @ViewBuilder
    private var devModeSection: some View {
        VStack(spacing: 12) {
            // Hidden tap target — 5 taps reveals the dev panel
            // (.opacity(0.001) instead of Color.clear — clear views don't receive taps in SwiftUI)
            Rectangle()
                .fill(Color.gray)
                .opacity(0.001)
                .frame(height: 24)
                .onTapGesture {
                    devTapCount += 1
                    if devTapCount >= 5 {
                        withAnimation { showDevEntry = true }
                    }
                }

            if showDevEntry {
                VStack(spacing: 10) {
                    HStack {
                        Image(systemName: "chevron.left.forwardslash.chevron.right")
                            .font(.system(size: 11))
                            .foregroundColor(scheme == .dark ? .brDkMuted : .brLtMuted)
                        Text("Developer Mode")
                            .font(BRFont.body(11, .medium))
                            .foregroundColor(scheme == .dark ? .brDkMuted : .brLtMuted)
                    }

                    // Optional display email
                    HStack(spacing: 10) {
                        Image(systemName: "envelope")
                            .font(.system(size: 13))
                            .foregroundColor(scheme == .dark ? .brDkSub : .brLtSub)
                            .frame(width: 18)
                        TextField("", text: $devEmail, prompt: Text("Email (leave empty for the developer password)").foregroundColor(.brPlaceholder))
                            .font(BRFont.body(14, .regular))
                            .foregroundColor(scheme == .dark ? .brDkText : .brLtText)
                            .autocorrectionDisabled()
                            .textInputAutocapitalization(.never)
                    }
                    .padding(.horizontal, 14)
                    .padding(.vertical, 11)
                    .background(HWFieldFill())
                    .clipShape(RoundedRectangle(cornerRadius: 10))
                    .overlay(RoundedRectangle(cornerRadius: 10)
                        .stroke(scheme == .dark ? Color.brDkBorder : Color.brLtBorder, lineWidth: 1))

                    // Password field
                    HStack(spacing: 10) {
                        Image(systemName: "lock")
                            .font(.system(size: 13))
                            .foregroundColor(scheme == .dark ? .brDkSub : .brLtSub)
                            .frame(width: 18)
                        SecureField("", text: $devPassword, prompt: Text("Password").foregroundColor(.brPlaceholder))
                            .font(BRFont.body(14, .regular))
                            .foregroundColor(scheme == .dark ? .brDkText : .brLtText)
                            .focused($devFieldFocused)
                            .onSubmit { tryDevBypass() }
                    }
                    .padding(.horizontal, 14)
                    .padding(.vertical, 11)
                    .background(HWFieldFill())
                    .clipShape(RoundedRectangle(cornerRadius: 10))
                    .overlay(RoundedRectangle(cornerRadius: 10)
                        .stroke(scheme == .dark ? Color.brDkBorder : Color.brLtBorder, lineWidth: 1))

                    Button(action: tryDevBypass) {
                        Text("Enter")
                            .font(BRFont.display(12))
                            
                            .padding(.horizontal, 24)
                            .padding(.vertical, 8)
                            .background(Color.brDkBorder)
                            .foregroundColor(scheme == .dark ? .brDkSub : .brLtSub)
                            .clipShape(RoundedRectangle(cornerRadius: 8))
                    }
                    .buttonStyle(.plain)
                    .disabled(auth.isLoading)

                    // Show progress and errors right here, so the button never seems to do nothing.
                    if auth.isLoading {
                        ProgressView().controlSize(.small)
                    } else if let err = auth.errorMessage {
                        Text(err)
                            .font(BRFont.body(12, .regular))
                            .foregroundColor(.brRed)
                            .multilineTextAlignment(.center)
                    }
                }
                .padding(.horizontal, 24)
                .transition(.opacity.combined(with: .move(edge: .bottom)))
            }
        }
    }

    private func tryDevBypass() {
        guard !devPassword.isEmpty else { return }
        devFieldFocused = false
        let email = devEmail.trimmingCharacters(in: .whitespaces)
        if email.isEmpty {
            // Same developer password as the website: no separate account needed.
            auth.devPasswordSignIn(password: devPassword)
        } else {
            auth.devSignIn(email: email, password: devPassword)   // a real developer account
        }
        devPassword = ""
    }

    // MARK: - Mode tab

    @ViewBuilder
    private func modeTab(title: String, active: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title)
                .font(BRFont.display(13))
                
                .frame(maxWidth: .infinity)
                .padding(.vertical, 10)
                .background(
                    active
                        ? (scheme == .dark ? Color.brAccent : Color.brGreen)
                        : Color.clear
                )
                .foregroundColor(
                    active
                        ? (scheme == .dark ? Color.brDkBg : .white)
                        : (scheme == .dark ? Color.brDkSub : Color.brLtSub)
                )
                .clipShape(RoundedRectangle(cornerRadius: 10))
        }
        .buttonStyle(.plain)
        .padding(3)
    }
}

// MARK: - Reusable text field

struct BRTextField: View {
    var placeholder: String
    @Binding var text: String
    var icon: String
    var keyboardType: UIKeyboardType = .default
    var textContentType: UITextContentType? = nil
    var autocapitalization: TextInputAutocapitalization = .sentences
    var isSecure: Bool = false
    /// Fixed text shown after the field (e.g. "@babson.edu"). People type only the part before it.
    var suffix: String? = nil
    /// When set, the suffix becomes a small menu so people can pick their school.
    var domainChoice: Binding<String>? = nil
    var domainOptions: [String] = []
    @Environment(\.colorScheme) var scheme

    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: icon)
                .font(.system(size: 15))
                .foregroundColor(scheme == .dark ? .brDkSub : .brLtSub)
                .frame(width: 20)

            Group {
                if isSecure {
                    SecureField("", text: $text, prompt: Text(placeholder).foregroundColor(.brPlaceholder))
                } else {
                    TextField("", text: $text, prompt: Text(placeholder).foregroundColor(.brPlaceholder))
                        .keyboardType(keyboardType)
                        .textInputAutocapitalization(autocapitalization)
                        .autocorrectionDisabled()
                }
            }
            .font(BRFont.body(15, .regular))
            .foregroundColor(scheme == .dark ? .brDkText : .brLtText)
            .if(textContentType != nil) { v in
                v.textContentType(textContentType!)
            }
            .onChange(of: text) { _, new in
                // If someone pastes a whole address, keep only the part before the @.
                if suffix != nil, let at = new.firstIndex(of: "@") {
                    // A pasted or autofilled address: keep the school if it's one we support.
                    let domain = String(new[at...]).lowercased()
                    if let choice = domainChoice, domainOptions.contains(domain) { choice.wrappedValue = domain }
                    text = String(new[..<at])
                }
            }

            if let choice = domainChoice, !domainOptions.isEmpty {
                Menu {
                    ForEach(domainOptions, id: \.self) { d in
                        Button(d) { choice.wrappedValue = d }
                    }
                } label: {
                    HStack(spacing: 3) {
                        Text(choice.wrappedValue).font(BRFont.body(15, .regular))
                        Image(systemName: "chevron.up.chevron.down").font(.system(size: 10))
                    }
                    .foregroundColor(scheme == .dark ? .brDkSub : .brLtSub)
                    .fixedSize()
                }
            } else if let suffix {
                Text(suffix)
                    .font(BRFont.body(15, .regular))
                    .foregroundColor(scheme == .dark ? .brDkSub : .brLtSub)
                    .fixedSize()
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 14)
        .background(HWFieldFill())
        .clipShape(RoundedRectangle(cornerRadius: 12))
        .overlay(
            RoundedRectangle(cornerRadius: 12)
                .stroke(scheme == .dark ? Color.brDkBorder : Color.brLtBorder, lineWidth: 1)
        )
    }
}

// MARK: - Phone number field with live formatting

struct PhoneField: View {
    @Binding var phoneNumber: String
    @Environment(\.colorScheme) var scheme

    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: "phone")
                .font(.system(size: 15))
                .foregroundColor(scheme == .dark ? .brDkSub : .brLtSub)
                .frame(width: 20)

            TextField("", text: $phoneNumber, prompt: Text("Phone number").foregroundColor(.brPlaceholder))
                .keyboardType(.phonePad)
                .textContentType(.telephoneNumber)
                .font(BRFont.body(15, .regular))
                .foregroundColor(scheme == .dark ? .brDkText : .brLtText)
                .onChange(of: phoneNumber) { _, new in
                    phoneNumber = Self.format(new)
                }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 14)
        .background(HWFieldFill())
        .clipShape(RoundedRectangle(cornerRadius: 12))
        .overlay(
            RoundedRectangle(cornerRadius: 12)
                .stroke(scheme == .dark ? Color.brDkBorder : Color.brLtBorder, lineWidth: 1)
        )
    }

    /// Formats a raw digit string as (XXX) XXX-XXXX while typing
    static func format(_ raw: String) -> String {
        var digits = raw.filter(\.isNumber)
        // Autofill and paste add the US country code (+1 617…); it isn't part of the 10 digits.
        if digits.count > 10, digits.hasPrefix("1") { digits.removeFirst() }
        let capped = String(digits.prefix(10))
        switch capped.count {
        case 0:        return ""
        case 1...3:    return "(\(capped)"
        case 4...6:
            let area = capped.prefix(3)
            let mid  = capped.dropFirst(3)
            return "(\(area)) \(mid)"
        default:
            let area = capped.prefix(3)
            let mid  = capped.dropFirst(3).prefix(3)
            let last = capped.dropFirst(6)
            return "(\(area)) \(mid)-\(last)"
        }
    }

    /// Strips formatting back to raw digits for storage/Firebase
    static func digits(_ formatted: String) -> String {
        var d = formatted.filter(\.isNumber)
        if d.count > 10, d.hasPrefix("1") { d.removeFirst() }
        return String(d.prefix(10))
    }
}

// Conditional modifier helper
extension View {
    @ViewBuilder
    func `if`<Content: View>(_ condition: Bool, transform: (Self) -> Content) -> some View {
        if condition { transform(self) } else { self }
    }
}

#Preview {
    AuthView()
}
