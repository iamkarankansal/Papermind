package com.papermind.service;

import com.papermind.entity.Role;
import com.papermind.entity.User;
import io.jsonwebtoken.ExpiredJwtException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.test.util.ReflectionTestUtils;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class JwtServiceTest {

    private static final String SECRET =
            "test-secret-long-enough-for-hmac-sha256-signing-0123456789-abcdefgh";

    private JwtService jwtService;

    @BeforeEach
    void setUp() {
        jwtService = new JwtService();
        ReflectionTestUtils.setField(jwtService, "secret", SECRET);
        ReflectionTestUtils.setField(jwtService, "expiration", 3_600_000L);
    }

    private UserDetails userDetails(String username) {
        return new CustomUserDetail(
                User.builder()
                        .id(1L)
                        .username(username)
                        .email(username + "@test.com")
                        .password("irrelevant")
                        .role(Role.USER)
                        .build()
        );
    }

    @Test
    @DisplayName("a generated token carries the username and validates for that user")
    void tokenRoundTripsTheUsername() {
        String token = jwtService.generateToken(userDetails("alice"));

        assertThat(jwtService.extractUsername(token)).isEqualTo("alice");
        assertThat(jwtService.isTokenValid(token, userDetails("alice"))).isTrue();
        assertThat(jwtService.isTokenExpired(token)).isFalse();
    }

    @Test
    @DisplayName("alice's token is not valid for bob")
    void tokenIsNotValidForAnotherUser() {
        String token = jwtService.generateToken(userDetails("alice"));

        assertThat(jwtService.isTokenValid(token, userDetails("bob"))).isFalse();
    }

    @Test
    @DisplayName("an expired token is refused at parse time, not silently accepted")
    void expiredTokenIsRefused() {
        ReflectionTestUtils.setField(jwtService, "expiration", -1_000L);
        String expired = jwtService.generateToken(userDetails("alice"));

        //  jjwt refuses to parse an expired token at all; JwtAuthenticationFilter catches
        //  this and simply leaves the security context empty, which yields a 401
        assertThatThrownBy(() -> jwtService.isTokenValid(expired, userDetails("alice")))
                .isInstanceOf(ExpiredJwtException.class);
    }

    @Test
    @DisplayName("a tampered token is refused")
    void tamperedTokenIsRefused() {
        String token = jwtService.generateToken(userDetails("alice"));
        String tampered = token.substring(0, token.length() - 4) + "aaaa";

        assertThatThrownBy(() -> jwtService.extractUsername(tampered))
                .isInstanceOf(Exception.class);
    }
}
