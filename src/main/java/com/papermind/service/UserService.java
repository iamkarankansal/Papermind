package com.papermind.service;

import com.papermind.dto.RegisterUserRequest;
import com.papermind.dto.UserDto;
import com.papermind.entity.Role;
import com.papermind.entity.User;
import com.papermind.repository.UserRepository;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class UserService {
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public UserDto registerUser(@Valid RegisterUserRequest registerUserRequest) {

        //  field-level validation is handled by bean validation on RegisterUserRequest
        if (userRepository.existsByUsername(registerUserRequest.username())) {
            throw new IllegalArgumentException("Username already exists");
        }
        //  email is a unique column too - check it instead of letting the DB throw
        if (userRepository.existsByEmail(registerUserRequest.email())) {
            throw new IllegalArgumentException("Email already registered");
        }

        User user = new User();
        user.setUsername(registerUserRequest.username());
        user.setEmail(registerUserRequest.email());
        user.setPassword(passwordEncoder.encode(registerUserRequest.password()));
        user.setRole(Role.USER);
        User savedUser = userRepository.save(user);
        return new UserDto(savedUser.getId(), savedUser.getUsername(), savedUser.getEmail(), savedUser.getRole());
    }
}
