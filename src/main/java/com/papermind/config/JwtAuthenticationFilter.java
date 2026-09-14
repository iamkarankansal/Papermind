package com.papermind.config;

import com.papermind.entity.User;
import com.papermind.repository.UserRepository;
import com.papermind.service.CustomUserDetail;
import com.papermind.service.JwtService;
import io.jsonwebtoken.JwtException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

@Slf4j
@Component
@RequiredArgsConstructor
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private final JwtService jwtService;

    private final UserRepository userRepository;

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {

        String authHeader = request.getHeader("Authorization");

        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            filterChain.doFilter(request, response);
            return;
        }

        String token = authHeader.substring(7);

        try {
            String username = jwtService.extractUsername(token);

            if (username != null && SecurityContextHolder.getContext().getAuthentication() == null) {

                //  single DB lookup per request (this used to hit the DB twice)
                User user = userRepository.findByUsername(username).orElse(null);

                if (user == null) {
                    log.debug("Token subject '{}' no longer exists", username);
                } else {
                    CustomUserDetail userDetail = new CustomUserDetail(user);

                    if (jwtService.isTokenValid(token, userDetail)) {
                        var authentication = new UsernamePasswordAuthenticationToken(
                                user, null, userDetail.getAuthorities()
                        );
                        authentication.setDetails(
                                new WebAuthenticationDetailsSource().buildDetails(request)
                        );
                        SecurityContextHolder.getContext().setAuthentication(authentication);
                    }
                }
            }

        } catch (JwtException | IllegalArgumentException e) {
            //  expired / malformed token is an ordinary event, not a crash:
            //  leave the context empty and let the entry point answer 401
            log.debug("Rejected JWT: {}", e.getMessage());
        } catch (Exception e) {
            log.warn("Unexpected error while authenticating request", e);
        }

        filterChain.doFilter(request, response);
    }
}
