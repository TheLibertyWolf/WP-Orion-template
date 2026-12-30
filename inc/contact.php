<?php
/** Formulaire de contact Orion, protégé par Cloudflare Turnstile. @package Orion26 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

function orion26_contact_enabled() {
	return (bool) orion26_setting( 'contact.enabled', true );
}

function orion26_contact_url( $status = '' ) {
	$url = home_url( '/contact/' );
	if ( '' !== $status ) {
		$url = add_query_arg( 'contact_status', sanitize_key( $status ), $url );
	}
	return $url . '#orion-contact';
}

function orion26_contact_redirect( $status ) {
	wp_safe_redirect( orion26_contact_url( $status ) );
	exit;
}

function orion26_contact_privacy_url() {
	$url = (string) orion26_setting( 'contact.privacy_url', '/charte-de-confidentialite/' );
	return str_starts_with( $url, '/' ) ? home_url( $url ) : $url;
}

function orion26_contact_notice( $status ) {
	$notices = array(
		'sent'     => array( 'success', 'Votre message a bien été envoyé. Merci de nous avoir contactés.' ),
		'rate'     => array( 'error', 'Veuillez patienter une minute avant d’envoyer un nouveau message.' ),
		'invalid'  => array( 'error', 'Merci de vérifier tous les champs obligatoires avant de recommencer.' ),
		'security' => array( 'error', 'La vérification de sécurité a échoué. Rechargez la page puis recommencez.' ),
		'mail'     => array( 'error', 'Le message n’a pas pu être envoyé pour le moment. Veuillez réessayer ultérieurement.' ),
	);
	if ( empty( $notices[ $status ] ) ) {
		return '';
	}
	list( $type, $message ) = $notices[ $status ];
	return sprintf( '<div class="orion-contact__notice orion-contact__notice--%1$s" role="%2$s">%3$s</div>', esc_attr( $type ), 'success' === $type ? 'status' : 'alert', esc_html( $message ) );
}

function orion26_contact_form_shortcode() {
	if ( ! orion26_contact_enabled() ) {
		return '<div class="orion-contact__notice orion-contact__notice--error" role="alert">Le formulaire est temporairement indisponible. Vous pouvez nous écrire à <a href="mailto:contact@franceracing.fr">contact@franceracing.fr</a>.</div>';
	}

	$site_key = trim( (string) orion26_setting( 'contact.turnstile_site_key', '' ) );
	$secret   = trim( (string) orion26_setting( 'contact.turnstile_secret_key', '' ) );
	if ( '' === $site_key || '' === $secret ) {
		return '<div class="orion-contact__notice orion-contact__notice--error" role="alert">Le formulaire est temporairement indisponible. Vous pouvez nous écrire à <a href="mailto:contact@franceracing.fr">contact@franceracing.fr</a>.</div>';
	}

	wp_enqueue_script( 'orion26-turnstile', 'https://challenges.cloudflare.com/turnstile/v0/api.js', array(), null, true );
	$status = isset( $_GET['contact_status'] ) ? sanitize_key( wp_unslash( $_GET['contact_status'] ) ) : '';
	ob_start();
	?>
	<div id="orion-contact" class="orion-contact">
		<?php echo wp_kses_post( orion26_contact_notice( $status ) ); ?>
		<p class="orion-contact__intro">Utilisez ce formulaire pour contacter la rédaction ou l’association France Racing.</p>
		<form class="orion-contact__form" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" method="post">
			<input type="hidden" name="action" value="orion26_contact_send">
			<?php wp_nonce_field( 'orion26_contact_send', 'orion26_contact_nonce' ); ?>
			<p class="orion-contact__field"><label for="orion-contact-name">Nom <span aria-hidden="true">*</span></label><input id="orion-contact-name" name="orion_contact_name" type="text" maxlength="100" autocomplete="name" required></p>
			<p class="orion-contact__field"><label for="orion-contact-email">Adresse e-mail <span aria-hidden="true">*</span></label><input id="orion-contact-email" name="orion_contact_email" type="email" maxlength="254" autocomplete="email" required></p>
			<p class="orion-contact__field"><label for="orion-contact-subject">Objet <span aria-hidden="true">*</span></label><input id="orion-contact-subject" name="orion_contact_subject" type="text" maxlength="160" required></p>
			<p class="orion-contact__field"><label for="orion-contact-message">Message <span aria-hidden="true">*</span></label><textarea id="orion-contact-message" name="orion_contact_message" rows="8" maxlength="5000" required></textarea></p>
			<p class="orion-contact__trap" aria-hidden="true"><label for="orion-contact-website">Site web</label><input id="orion-contact-website" name="orion_contact_website" type="text" tabindex="-1" autocomplete="off"></p>
			<p class="orion-contact__consent"><label><input name="orion_contact_consent" type="checkbox" value="1" required> J’accepte que mes informations soient utilisées uniquement pour répondre à ma demande, conformément à la <a href="<?php echo esc_url( orion26_contact_privacy_url() ); ?>">charte de confidentialité</a>.</label></p>
			<div class="cf-turnstile" data-sitekey="<?php echo esc_attr( $site_key ); ?>" data-language="fr" data-theme="auto" data-response-field-name="orion_contact_turnstile"></div>
			<noscript><p class="orion-contact__notice orion-contact__notice--error">JavaScript est nécessaire pour la vérification anti-spam.</p></noscript>
			<p><button class="orion-contact__submit" type="submit">Envoyer le message</button></p>
		</form>
	</div>
	<?php
	return (string) ob_get_clean();
}
add_shortcode( 'orion_contact_form', 'orion26_contact_form_shortcode' );
add_shortcode( 'fr_contact_form', 'orion26_contact_form_shortcode' );

function orion26_contact_request_ip() {
	return isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( (string) $_SERVER['REMOTE_ADDR'] ) : '';
}

function orion26_contact_verify_turnstile( $token ) {
	$secret = trim( (string) orion26_setting( 'contact.turnstile_secret_key', '' ) );
	if ( '' === $secret || '' === $token ) {
		return false;
	}
	$response = wp_remote_post(
		'https://challenges.cloudflare.com/turnstile/v0/siteverify',
		array(
			'timeout' => 10,
			'body' => array(
				'secret'   => $secret,
				'response' => $token,
				'remoteip' => orion26_contact_request_ip(),
			),
		)
	);
	if ( is_wp_error( $response ) || 200 !== wp_remote_retrieve_response_code( $response ) ) {
		return false;
	}
	$body = json_decode( wp_remote_retrieve_body( $response ), true );
	if ( ! is_array( $body ) || empty( $body['success'] ) ) {
		return false;
	}
	$expected_host = preg_replace( '/^www\\./', '', strtolower( (string) wp_parse_url( home_url( '/' ), PHP_URL_HOST ) ) );
	$verified_host = preg_replace( '/^www\\./', '', strtolower( (string) ( $body['hostname'] ?? '' ) ) );
	return '' !== $expected_host && hash_equals( $expected_host, $verified_host );
}

function orion26_contact_handle_submission() {
	if ( ! orion26_contact_enabled() || ! isset( $_SERVER['REQUEST_METHOD'] ) || 'POST' !== strtoupper( (string) $_SERVER['REQUEST_METHOD'] ) ) {
		orion26_contact_redirect( 'invalid' );
	}
	$nonce = isset( $_POST['orion26_contact_nonce'] ) ? sanitize_text_field( wp_unslash( $_POST['orion26_contact_nonce'] ) ) : '';
	if ( ! wp_verify_nonce( $nonce, 'orion26_contact_send' ) ) {
		orion26_contact_redirect( 'security' );
	}
	$honeypot = isset( $_POST['orion_contact_website'] ) ? trim( (string) wp_unslash( $_POST['orion_contact_website'] ) ) : '';
	if ( '' !== $honeypot ) {
		orion26_contact_redirect( 'sent' );
	}
	$rate_key = 'orion26_contact_' . hash_hmac( 'sha256', orion26_contact_request_ip(), wp_salt( 'nonce' ) );
	if ( get_transient( $rate_key ) ) {
		orion26_contact_redirect( 'rate' );
	}
	$token = isset( $_POST['orion_contact_turnstile'] ) ? sanitize_text_field( wp_unslash( $_POST['orion_contact_turnstile'] ) ) : '';
	if ( ! orion26_contact_verify_turnstile( $token ) ) {
		orion26_contact_redirect( 'security' );
	}
	$name    = isset( $_POST['orion_contact_name'] ) ? sanitize_text_field( wp_unslash( $_POST['orion_contact_name'] ) ) : '';
	$email   = isset( $_POST['orion_contact_email'] ) ? sanitize_email( wp_unslash( $_POST['orion_contact_email'] ) ) : '';
	$subject = isset( $_POST['orion_contact_subject'] ) ? sanitize_text_field( wp_unslash( $_POST['orion_contact_subject'] ) ) : '';
	$message = isset( $_POST['orion_contact_message'] ) ? sanitize_textarea_field( wp_unslash( $_POST['orion_contact_message'] ) ) : '';
	$consent = isset( $_POST['orion_contact_consent'] ) && '1' === (string) $_POST['orion_contact_consent'];
	if ( '' === $name || mb_strlen( $name ) > 100 || ! is_email( $email ) || '' === $subject || mb_strlen( $subject ) > 160 || '' === $message || mb_strlen( $message ) > 5000 || ! $consent ) {
		orion26_contact_redirect( 'invalid' );
	}
	$recipient = sanitize_email( (string) orion26_setting( 'contact.recipient', 'contact@franceracing.fr' ) );
	if ( ! is_email( $recipient ) ) {
		orion26_contact_redirect( 'mail' );
	}
	$mail_subject = sprintf( '[France Racing] %s', $subject );
	$mail_body = "Nom : {$name}\\nE-mail : {$email}\\nObjet : {$subject}\\n\\nMessage :\\n{$message}\\n";
	$headers = array( 'Content-Type: text/plain; charset=UTF-8', 'Reply-To: ' . $email );
	if ( ! wp_mail( $recipient, $mail_subject, $mail_body, $headers ) ) {
		orion26_contact_redirect( 'mail' );
	}
	set_transient( $rate_key, 1, MINUTE_IN_SECONDS );
	orion26_contact_redirect( 'sent' );
}
add_action( 'admin_post_nopriv_orion26_contact_send', 'orion26_contact_handle_submission' );
add_action( 'admin_post_orion26_contact_send', 'orion26_contact_handle_submission' );
