-- Barrido de LEDs · Tang Nano 9K
-- Autor: Roly S. Gutierrez Benito · FPGAeduDesign · https://rsgbmint.github.io/en/
library ieee;
use ieee.std_logic_1164.all;

-- FSM del barrido. Con 4 LEDs: 1000 1100 1110 1111 0000 0001 0011 0111 1111 y se repite.
-- phase: "01" llenado desde la izquierda, "00" todo apagado, "10" llenado desde la derecha.
entity sweep_fsm is
    generic (N : positive := 6);
    port (
        clk, reset, tick : in std_logic;
        phase : out std_logic_vector(1 downto 0);
        lit : out natural range 0 to N   -- LEDs encendidos en el llenado actual
    );
end entity;

architecture rtl of sweep_fsm is
    type state_t is (FILL_LEFT, ALL_OFF, FILL_RIGHT);
    signal state : state_t := FILL_LEFT;
    signal next_state : state_t;
    signal count : natural range 1 to N := 1;
begin
    process(clk) begin
        if rising_edge(clk) then
            if reset = '1' then
                state <= FILL_LEFT;
                count <= 1;
            elsif tick = '1' then
                state <= next_state;
                -- La cuenta vuelve a 1 al terminar un llenado o al salir de ALL_OFF.
                if state = ALL_OFF or count = N then count <= 1; else count <= count + 1; end if;
            end if;
        end if;
    end process;

    process(all) begin
        next_state <= state;
        case state is
            when FILL_LEFT => if count = N then next_state <= ALL_OFF; end if;
            when ALL_OFF => next_state <= FILL_RIGHT;
            when FILL_RIGHT => if count = N then next_state <= FILL_LEFT; end if;
        end case;
    end process;

    phase <= "01" when state = FILL_LEFT else "10" when state = FILL_RIGHT else "00";
    lit <= count;
end architecture;
