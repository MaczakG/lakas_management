using Lakaskezelo.Domain.Enums;

namespace Lakaskezelo.Api.Contracts;

public record LoginRequest(string Email, string Password);
public record LoginChallengeResponse(Guid ChallengeId);
public record VerifyTwoFactorRequest(Guid ChallengeId, string Code);
public record AuthResponse(string AccessToken, DateTime ExpiresAt, UserDto User, string CompanyName);
public record MeResponse(UserDto User, string CompanyName);
// Pending: meghívott, aki még nem fogadta el a meghívót (vagy meg nem erősített regisztráció).
public record UserDto(Guid Id, string Email, string FullName, bool IsActive, DateTime CreatedAt, UserRole Role, bool Pending);
public record ForgotPasswordRequest(string Email);
public record ResetPasswordRequest(string Token, string NewPassword);
public record InviteUserRequest(string Email, string FullName, UserRole Role);
public record UpdateUserRequest(string Email, string FullName, bool IsActive, UserRole Role);
// Google-lel regisztrálva (GoogleCredential) az e-mail-cím a Google-fiókból jön, és jelszó nem kell.
public record RegisterRequest(string CompanyName, string FullName, string? Email, string? Password, bool AcceptTerms, bool IsBusiness = false,
    string? Address = null, string? Phone = null, string? GoogleCredential = null);
public record GoogleLoginRequest(string Credential);
// Google-belépés új e-mail-címmel: a regisztráció kiegészítése következik (a név és a cím a Google-fiókból).
public record GoogleSignupResponse(bool NeedsRegistration, string Email, string FullName);
public record TokenRequest(string Token);
public record InviteInfoResponse(string Email, string FullName, string CompanyName);
public record AcceptInviteRequest(string Token, string? FullName, string Password);

public record PlatformAdminDto(Guid Id, string Email, string FullName);
public record PlatformAuthResponse(string AccessToken, DateTime ExpiresAt, PlatformAdminDto Admin);
