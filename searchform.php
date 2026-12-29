<form role="search" method="get" class="search-form" action="<?php echo esc_url( home_url( '/' ) ); ?>">
	<label for="orion-search"><?php esc_html_e( 'Rechercher sur France Racing', 'orion26' ); ?></label>
	<div><input id="orion-search" type="search" name="s" value="<?php echo esc_attr( get_search_query() ); ?>" placeholder="<?php esc_attr_e( 'Pilote, écurie, championnat…', 'orion26' ); ?>"><button type="submit"><?php esc_html_e( 'Rechercher', 'orion26' ); ?></button></div>
</form>
